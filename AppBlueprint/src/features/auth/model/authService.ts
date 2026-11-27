import { analytics } from '@/core/analytics/analytics';
import { isAppError } from '@/core/errors/AppError';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { createLogger } from '@/core/monitoring/logger';
import { configureHttpAuth } from '@/core/network/httpClient';
import { queryClient } from '@/core/query/queryClient';
import { secureStorage, type StoredSession } from '@/core/storage/secureStorage';

import { authApi, type Credentials } from '../api/authApi';
import { useSessionStore } from './sessionStore';
import type { SignOutReason, User } from './types';

/**
 * Owns the session lifecycle: restore → sign in → refresh → sign out.
 * The single writer of sessionStore and of the stored credentials.
 */
const log = createLogger('auth');

let session: StoredSession | null = null;
let signOutInFlight: Promise<void> | null = null;

function onSignedIn(user: User): void {
  useSessionStore.getState().setAuthenticated(user);
  crashReporter.setUser({ id: user.id });
  analytics.identify(user.id);
}

async function refreshAccessToken(): Promise<string | null> {
  if (!session) {
    return null;
  }
  try {
    const tokens = await authApi.refresh(session.refreshToken);
    session = tokens;
    await secureStorage.saveSession(tokens);
    log.info('Access token refreshed');
    return tokens.accessToken;
  } catch (error) {
    log.warn('Token refresh failed', { kind: isAppError(error) ? error.kind : 'unknown' });
    return null;
  }
}

async function performSignOut(reason: SignOutReason): Promise<void> {
  analytics.track('logout_completed', { reason });
  session = null;
  try {
    await secureStorage.clearSession();
  } catch (error) {
    log.error('Failed to clear secure storage on sign-out', error);
  }
  // Drop every cached server response that belonged to the previous user.
  queryClient.clear();
  analytics.reset();
  crashReporter.setUser(null);
  useSessionStore.getState().setUnauthenticated();
  log.info('Signed out', { reason });
}

export const authService = {
  /** Registers token injection/refresh with the HTTP layer. Call once at startup. */
  install(): void {
    configureHttpAuth({
      getAccessToken: () => session?.accessToken ?? null,
      refreshAccessToken,
      onSessionExpired: () => {
        authService.signOut('session_expired').catch(error => log.error('signOut failed', error));
      },
    });
  },

  async restoreSession(): Promise<void> {
    try {
      session = await secureStorage.readSession();
    } catch (error) {
      log.error('Failed to read stored session', error);
      session = null;
    }
    if (!session) {
      useSessionStore.getState().setUnauthenticated();
      return;
    }
    try {
      onSignedIn(await authApi.me());
    } catch (error) {
      if (isAppError(error) && error.kind === 'unauthorized') {
        return; // onSessionExpired already signed the user out
      }
      // Offline / server issue: keep the user signed in; profile loads later.
      log.warn('Session restored without profile', {
        kind: isAppError(error) ? error.kind : 'unknown',
      });
      useSessionStore.getState().setAuthenticated(null);
    }
  },

  async signIn(credentials: Credentials): Promise<User> {
    const { user, tokens } = await authApi.login(credentials);
    await secureStorage.saveSession(tokens);
    session = tokens;
    onSignedIn(user);
    return user;
  },

  /** Idempotent: concurrent calls (e.g. several 401s) share one sign-out. */
  signOut(reason: SignOutReason): Promise<void> {
    if (!signOutInFlight) {
      signOutInFlight = performSignOut(reason).finally(() => {
        signOutInFlight = null;
      });
    }
    return signOutInFlight;
  },
};
