import { z } from 'zod';

import { analytics } from '@/core/analytics/analytics';
import { createLogger } from '@/core/monitoring/logger';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { configureHttpAuth } from '@/core/network/httpClient';
import { queryClient } from '@/core/query/queryClient';
import {
  appLockSecret,
  type AuthPrompt,
  type UnlockResult,
} from '@/core/security/appLock/appLockSecret';
import { useAppLockStore } from '@/core/security/appLock/appLockStore';
import { clearKeychainOnFreshInstall } from '@/core/storage/installGuard';
import { secureStorage } from '@/core/storage/secureStorage';

import { authRepository, devAdmin } from '../data';
import { AuthError, isAuthError } from './errors';
import { signInWithProvider, type ExternalProvider } from './externalSignIn';
import { useSessionStore } from './sessionStore';
import type {
  AuthResult,
  OtpChallenge,
  Role,
  SellerStatus,
  SessionTokens,
  SignOutReason,
  User,
} from './types';

/**
 * Owns the session lifecycle: restore → sign in/up → (lock/unlock) → sign out.
 * The only writer of the session store and of stored credentials.
 *
 * Where the session lives:
 *  - App lock OFF: a normal Keychain/Keystore item (secureStorage).
 *  - App lock ON:  sealed INSIDE the biometric/passcode-protected item. A cold start then cannot
 *    resume the session without real authentication, and every unlock re-validates the token
 *    (a faked unlock on a hooked device yields no valid session).
 */
const log = createLogger('auth');

const sealedSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

let tokens: SessionTokens | null = null;
let signOutInFlight: Promise<void> | null = null;

/** Writes the session, THEN keeps it in memory: a failed write must not leave usable tokens. */
async function persist(next: SessionTokens): Promise<void> {
  if (await appLockSecret.exists()) {
    if (!(await appLockSecret.replaceSecret(JSON.stringify(next)))) {
      throw new Error('Could not store the session in the app-lock item');
    }
  } else {
    await secureStorage.saveSession(next);
  }
  tokens = next;
}

/**
 * A NEW session (sign-in/up) never inherits a lock: a sealed item left by a failed sign-out
 * would otherwise lock the next user behind a lock they never turned on.
 */
async function startNewSession(result: AuthResult): Promise<User> {
  if (await appLockSecret.exists()) {
    await appLockSecret.disable();
    useAppLockStore.getState().setEnabled(false);
  }
  return onAuthenticated(result);
}

async function onAuthenticated(result: AuthResult): Promise<User> {
  await persist(result.tokens);
  useSessionStore.getState().setAuthenticated(result.user);
  crashReporter.setUser({ id: result.user.id });
  analytics.identify(result.user.id);
  return result.user;
}

async function performSignOut(reason: SignOutReason): Promise<void> {
  analytics.track('logout_completed', { reason });
  const current = tokens;
  tokens = null;
  if (current) {
    await authRepository
      .signOut(current.refreshToken)
      .catch(error => log.warn('Session revoke failed', { error: String(error) }));
  }
  await secureStorage
    .clearSession()
    .catch(error => log.error('Failed to clear stored session', error));
  // App lock is an account-level setting: never carry it (or its sealed session) to the next user.
  useAppLockStore.getState().setEnabled(false);
  await appLockSecret
    .disable()
    .catch(error => log.error('Failed to remove app-lock secret', error));
  queryClient.clear(); // drop every cached response of the previous user
  analytics.reset();
  crashReporter.setUser(null);
  useSessionStore.getState().setUnauthenticated();
  log.info('Signed out', { reason });
}

function currentUser(): User {
  const user = useSessionStore.getState().user;
  if (!user) {
    throw new Error('No signed-in user');
  }
  return user;
}

export const authService = {
  /** Registers token injection + refresh with the HTTP layer (DATA_SOURCE=api). */
  install(): void {
    configureHttpAuth({
      getAccessToken: () => tokens?.accessToken ?? null,
      // 401 from the API → rotate the refresh token once (the HTTP layer makes concurrent 401s share
      // one call). Persisted before use, so a crash can't leave the device with a retired token.
      refreshAccessToken: async () => {
        const current = tokens;
        if (!current) return null;
        try {
          await onAuthenticated(await authRepository.resumeSession(current.refreshToken));
          return tokens?.accessToken ?? null;
        } catch (error) {
          log.warn('Access token refresh failed', {
            code: isAuthError(error) ? error.code : 'unknown',
          });
          return null;
        }
      },
      onSessionExpired: () => {
        authService.signOut('session_expired').catch(error => log.error('signOut failed', error));
      },
    });
  },

  async restoreSession(): Promise<void> {
    await clearKeychainOnFreshInstall();
    if (await appLockSecret.exists()) {
      useSessionStore.getState().setLocked(); // sealed: wait for unlock (completeUnlock)
      return;
    }
    const stored = await secureStorage.readSession().catch(() => null);
    if (!stored) {
      useSessionStore.getState().setUnauthenticated();
      return;
    }
    try {
      await onAuthenticated(await authRepository.resumeSession(stored.refreshToken));
    } catch (error) {
      log.warn('Stored session could not be resumed', {
        code: isAuthError(error) ? error.code : 'unknown',
      });
      if (isAuthError(error) && error.code === 'session_invalid') {
        await authService.signOut('session_expired'); // the server said no: really signed out
      } else {
        // Storage hiccup, database busy, network down (with the backend)…: keep the stored session
        // and let the user retry, instead of signing them out (Phase 8 audit H1).
        useSessionStore.getState().setRestoreFailed();
      }
    }
  },

  /** "Try again" after `restore_failed`. Never throws (a new failure just shows the retry again). */
  async retryRestore(): Promise<void> {
    useSessionStore.getState().setRestoring();
    await authService.restoreSession().catch(() => useSessionStore.getState().setRestoreFailed());
  },

  /**
   * Called with the value unsealed by the lock screen. Cold start: resumes (and rotates) the sealed
   * session. Runtime lock: the value must equal the session already in memory.
   */
  async completeUnlock(secret: string): Promise<boolean> {
    const parsed = (() => {
      try {
        return sealedSessionSchema.safeParse(JSON.parse(secret));
      } catch {
        return null;
      }
    })();
    if (!parsed?.success) {
      return false;
    }
    if (tokens) {
      return parsed.data.refreshToken === tokens.refreshToken;
    }
    try {
      await onAuthenticated(await authRepository.resumeSession(parsed.data.refreshToken));
      return true;
    } catch (error) {
      log.warn('Sealed session could not be resumed', {
        code: isAuthError(error) ? error.code : 'unknown',
      });
      return false;
    }
  },

  /** Step 1: send a code to the number (E.164). */
  requestOtp(phone: string): Promise<OtpChallenge> {
    return authRepository.requestOtp({ phone });
  },

  /**
   * Step 2: an existing number signs in to its account; a new number returns a registration ticket
   * for step 3. The ticket is kept by the caller in memory only.
   */
  async verifyOtp(input: {
    challengeId: string;
    code: string;
  }): Promise<
    { status: 'signed_in'; user: User } | { status: 'profile_required'; registrationToken: string }
  > {
    const result = await authRepository.verifyOtp(input);
    if (result.status === 'profile_required') {
      return result;
    }
    return { status: 'signed_in', user: await startNewSession(result) };
  },

  /** Step 3 (new numbers only): create the account and sign in. */
  async completeRegistration(input: {
    registrationToken: string;
    displayName: string;
  }): Promise<User> {
    return startNewSession(await authRepository.completeRegistration(input));
  },

  async signInWith(provider: ExternalProvider): Promise<User> {
    return startNewSession(await signInWithProvider(provider));
  },

  /** Idempotent: concurrent calls share one sign-out. */
  signOut(reason: SignOutReason): Promise<void> {
    if (!signOutInFlight) {
      signOutInFlight = performSignOut(reason).finally(() => {
        signOutInFlight = null;
      });
    }
    return signOutInFlight;
  },

  /** Moves the session into the biometric-protected item (proving the user can unlock it). */
  async enableAppLock(prompt: AuthPrompt): Promise<UnlockResult> {
    if (!tokens) {
      return 'failed';
    }
    const result = await appLockSecret.enable(prompt, JSON.stringify(tokens));
    if (result === 'unlocked') {
      await secureStorage.clearSession();
    }
    return result;
  },

  /** Moves the session back into the normal secure item, then removes the protected one. */
  /**
   * Moves the session back to the normal secure item, then removes the protected one. Requires real
   * authentication first (Face ID / fingerprint / passcode): someone holding an unlocked phone can't
   * quietly switch the lock off. The unsealed value must be this session.
   */
  async disableAppLock(prompt: AuthPrompt): Promise<UnlockResult> {
    const { result, secret } = await appLockSecret.unlock(prompt);
    if (result !== 'unlocked') {
      return result;
    }
    const parsed = (() => {
      try {
        return sealedSessionSchema.safeParse(JSON.parse(secret ?? ''));
      } catch {
        return null;
      }
    })();
    if (!parsed?.success || (tokens && parsed.data.refreshToken !== tokens.refreshToken)) {
      return 'failed';
    }
    if (tokens) {
      await secureStorage.saveSession(tokens);
    }
    await appLockSecret.disable();
    return 'unlocked';
  },

  /** Test seam: simulates process death (memory cleared, storage untouched). */
  async forgetInMemorySessionForTests(): Promise<void> {
    tokens = null;
  },

  setRole(role: Role): void {
    useSessionStore.getState().setRequestedRole(role);
    analytics.track('role_switched', { role });
  },

  async applyForSeller(storeName: string): Promise<User> {
    const user = await authRepository.applyForSeller(currentUser().id, storeName);
    useSessionStore.getState().setUser(user);
    return user;
  },

  /** DEV ONLY — stands in for the admin decision the backend will make. */
  async decideSellerApplication(
    decision: Extract<SellerStatus, 'approved' | 'rejected'>,
  ): Promise<User> {
    if (!__DEV__) {
      // The real decision is an admin action on the backend; never reachable in release builds.
      throw new AuthError('not_allowed');
    }
    const user = await devAdmin.decideSellerApplication(currentUser().id, decision);
    useSessionStore.getState().setUser(user);
    return user;
  },
};
