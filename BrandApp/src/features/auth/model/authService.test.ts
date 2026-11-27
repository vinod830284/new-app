import type { SqlDatabase } from '@/core/database/types';
import { queryClient } from '@/core/query/queryClient';
import { appLockSecret } from '@/core/security/appLock/appLockSecret';
import { useAppLockStore } from '@/core/security/appLock/appLockStore';
import { kvStorage, StorageKeys } from '@/core/storage/kvStorage';
import { secureStorage } from '@/core/storage/secureStorage';
import { createSeededDatabase, DEMO } from '@/test/seededDatabase';

import { createLocalAuthRepository } from '../data/localAuthRepository';
import { authService } from './authService';
import { useSessionStore } from './sessionStore';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

const PROMPT = { title: 'Unlock', cancel: 'Cancel' };
const repo = () => createLocalAuthRepository(async () => mockDb);
const sealed = async () => (await appLockSecret.unlock(PROMPT)).secret;

/** Signs a demo number in through the service, like the login screen does. */
async function signIn(who: keyof typeof DEMO) {
  const challenge = await authService.requestOtp(DEMO[who].phone);
  const result = await authService.verifyOtp({
    challengeId: challenge.challengeId,
    code: challenge.devCode!,
  });
  if (result.status !== 'signed_in') throw new Error('expected an existing account');
  return result.user;
}

beforeEach(async () => {
  mockDb = await createSeededDatabase();
  await authService.signOut('user'); // reset module state between tests
  kvStorage.setString(StorageKeys.installMarker, 'installed');
  useSessionStore.setState({ status: 'restoring', user: null, requestedRole: 'buyer' });
});

describe('sign in / restore / sign out', () => {
  it('signs in, keeps tokens out of global state, and stores them securely', async () => {
    const user = await signIn('buyer');
    expect(useSessionStore.getState()).toMatchObject({ status: 'authenticated', user });
    const stored = await secureStorage.readSession();
    expect(stored?.refreshToken).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(useSessionStore.getState())).not.toContain(stored!.refreshToken);
  });

  it('restores the session on the next launch and ROTATES the stored token', async () => {
    await signIn('buyer');
    const before = await secureStorage.readSession();
    await authService.restoreSession();
    const after = await secureStorage.readSession();
    expect(useSessionStore.getState().status).toBe('authenticated');
    expect(after?.refreshToken).not.toBe(before?.refreshToken);
    await expect(repo().resumeSession(before!.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
    });
  });

  it('a transient failure while restoring KEEPS the session and offers a retry (audit H1)', async () => {
    await signIn('buyer');
    const stored = await secureStorage.readSession();
    await authService.forgetInMemorySessionForTests();
    const realDb = mockDb;
    mockDb = {
      ...realDb,
      execute: async () => {
        throw new Error('database is locked');
      },
    } as never;
    await authService.restoreSession();
    expect(useSessionStore.getState().status).toBe('restore_failed');
    await expect(secureStorage.readSession()).resolves.toEqual(stored); // not deleted

    mockDb = realDb;
    await authService.retryRestore();
    expect(useSessionStore.getState().status).toBe('authenticated');
  });

  it('ends unauthenticated without a stored session, or with a revoked one', async () => {
    await authService.restoreSession();
    expect(useSessionStore.getState().status).toBe('unauthenticated');

    await secureStorage.saveSession({ accessToken: 'a', refreshToken: 'f'.repeat(64) });
    await authService.restoreSession();
    expect(useSessionStore.getState().status).toBe('unauthenticated');
    await expect(secureStorage.readSession()).resolves.toBeNull();
  });

  it('sign-out revokes the session server-side (here: in the DB), clears storage and cached data', async () => {
    await signIn('buyer');
    const stored = await secureStorage.readSession();
    queryClient.setQueryData(['catalog'], ['cached']);

    await authService.signOut('user');

    await expect(repo().resumeSession(stored!.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
    });
    await expect(secureStorage.readSession()).resolves.toBeNull();
    expect(queryClient.getQueryData(['catalog'])).toBeUndefined();
    expect(useSessionStore.getState()).toMatchObject({ status: 'unauthenticated', user: null });
  });
});

describe('app lock seals the session (security review R1)', () => {
  it('moves the session into the biometric item when app lock is enabled', async () => {
    await signIn('buyer');
    await expect(authService.enableAppLock(PROMPT)).resolves.toBe('unlocked');
    await expect(secureStorage.readSession()).resolves.toBeNull(); // no unprotected copy left
    expect(JSON.parse((await sealed())!)).toHaveProperty('refreshToken');
  });

  it('cold start: status "locked" until a VALID sealed session is presented', async () => {
    await signIn('buyer');
    await authService.enableAppLock(PROMPT);
    const sealedSession = (await sealed())!;

    // Simulate a fresh process: drop in-memory tokens WITHOUT touching storage.
    await authService.forgetInMemorySessionForTests();
    useSessionStore.setState({ status: 'restoring', user: null });

    await authService.restoreSession();
    expect(useSessionStore.getState().status).toBe('locked');

    await expect(authService.completeUnlock('{}')).resolves.toBe(false); // faked unlock: no token
    await expect(authService.completeUnlock('not json')).resolves.toBe(false);
    expect(useSessionStore.getState().status).toBe('locked');

    await expect(authService.completeUnlock(sealedSession)).resolves.toBe(true);
    expect(useSessionStore.getState().status).toBe('authenticated');
    expect(await sealed()).not.toBe(sealedSession); // rotated inside the protected item
  });

  it('runtime unlock must present the SAME session as in memory', async () => {
    await signIn('buyer');
    await authService.enableAppLock(PROMPT);
    const current = (await sealed())!;
    await expect(authService.completeUnlock(current)).resolves.toBe(true);
    await expect(
      authService.completeUnlock(JSON.stringify({ accessToken: 'x', refreshToken: 'y' })),
    ).resolves.toBe(false);
  });

  it('disabling app lock moves the session back to normal secure storage', async () => {
    await signIn('buyer');
    await authService.enableAppLock(PROMPT);
    await expect(authService.disableAppLock(PROMPT)).resolves.toBe('unlocked');
    await expect(appLockSecret.exists()).resolves.toBe(false);
    await expect(secureStorage.readSession()).resolves.not.toBeNull();
  });

  it('turning app lock off requires authentication; a cancelled prompt changes nothing', async () => {
    await signIn('buyer');
    await authService.enableAppLock(PROMPT);
    jest.spyOn(appLockSecret, 'unlock').mockResolvedValueOnce({ result: 'cancelled' });
    await expect(authService.disableAppLock(PROMPT)).resolves.toBe('cancelled');
    await expect(appLockSecret.exists()).resolves.toBe(true); // still sealed
    await expect(secureStorage.readSession()).resolves.toBeNull(); // no unprotected copy
    // A faked "unlocked" without this session's value is refused too.
    jest.spyOn(appLockSecret, 'unlock').mockResolvedValueOnce({
      result: 'unlocked',
      secret: JSON.stringify({ accessToken: 'x', refreshToken: 'y' }),
    });
    await expect(authService.disableAppLock(PROMPT)).resolves.toBe('failed');
    await expect(appLockSecret.exists()).resolves.toBe(true);
  });

  it('a failed sealed write keeps the session out of memory (unlock fails, status stays locked)', async () => {
    await signIn('buyer');
    await authService.enableAppLock(PROMPT);
    const sealedSession = (await sealed())!;
    await authService.forgetInMemorySessionForTests();
    useSessionStore.setState({ status: 'locked', user: null });

    const replace = jest.spyOn(appLockSecret, 'replaceSecret').mockResolvedValueOnce(false);
    await expect(authService.completeUnlock(sealedSession)).resolves.toBe(false);
    expect(useSessionStore.getState().status).toBe('locked');
    // Nothing usable was kept: a runtime "unlock" with the old value is not accepted either.
    await expect(authService.completeUnlock(sealedSession)).resolves.toBe(false);
    replace.mockRestore();
  });

  it('a new sign-in never inherits a sealed item left behind by a failed sign-out', async () => {
    await appLockSecret.enable(PROMPT, JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    useAppLockStore.getState().setEnabled(false);

    await signIn('buyer');

    await expect(appLockSecret.exists()).resolves.toBe(false);
    await expect(secureStorage.readSession()).resolves.not.toBeNull();
  });

  it('sign-out removes the sealed session and turns app lock off', async () => {
    await signIn('buyer');
    await authService.enableAppLock(PROMPT);
    useAppLockStore.getState().setEnabled(true);
    await authService.signOut('user');
    await expect(appLockSecret.exists()).resolves.toBe(false);
    expect(useAppLockStore.getState().enabled).toBe(false);
  });
});

describe('phone sign-in', () => {
  it('creates an account for a new number only after the code AND the profile step', async () => {
    const challenge = await authService.requestOtp('+919812345678');
    const result = await authService.verifyOtp({
      challengeId: challenge.challengeId,
      code: challenge.devCode!,
    });
    expect(result.status).toBe('profile_required');
    expect(useSessionStore.getState().status).not.toBe('authenticated'); // no account yet
    if (result.status !== 'profile_required') return;

    const user = await authService.completeRegistration({
      registrationToken: result.registrationToken,
      displayName: 'Priya',
    });
    expect(useSessionStore.getState()).toMatchObject({ status: 'authenticated', user });
    expect(user.phone).toBe('+919812345678');
  });
});

describe('roles and seller application', () => {
  it('a buyer cannot switch into seller mode; an approved seller can', async () => {
    await signIn('buyer');
    authService.setRole('seller');
    const { user, requestedRole } = useSessionStore.getState();
    const { effectiveRole } = jest.requireActual<typeof import('./permissions')>('./permissions');
    expect(effectiveRole(user, requestedRole)).toBe('buyer');

    await authService.signOut('user');
    await signIn('seller');
    authService.setRole('seller');
    const after = useSessionStore.getState();
    expect(effectiveRole(after.user, after.requestedRole)).toBe('seller');
  });

  it('applying and the (dev) approval update the signed-in user', async () => {
    await signIn('buyer');
    expect((await authService.applyForSeller('Asha Studio')).seller?.status).toBe('pending');
    expect((await authService.decideSellerApplication('approved')).seller?.status).toBe('approved');
    expect(useSessionStore.getState().user?.seller?.status).toBe('approved');
  });

  it('the dev-only seller decision is refused in release builds', async () => {
    await signIn('pending');
    const dev = (globalThis as unknown as { __DEV__: boolean }).__DEV__;
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
    try {
      await expect(authService.decideSellerApplication('approved')).rejects.toMatchObject({
        code: 'not_allowed',
      });
    } finally {
      (globalThis as unknown as { __DEV__: boolean }).__DEV__ = dev;
    }
    expect(useSessionStore.getState().user?.seller?.status).toBe('pending');
  });

  it('hidden sign-in providers report "unavailable" until configured', async () => {
    await expect(authService.signInWith('google')).rejects.toMatchObject({
      code: 'provider_unavailable',
    });
  });
});
