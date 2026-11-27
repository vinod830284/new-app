import { queryClient } from '@/core/query/queryClient';
import { secureStorage } from '@/core/storage/secureStorage';
import { mockFetch } from '@/test/mockFetch';

import { authService } from './authService';
import { useSessionStore } from './sessionStore';

const userDto = { id: 1, username: 'emilys', firstName: 'Emily', lastName: 'Johnson' };

describe('authService', () => {
  beforeAll(() => authService.install());
  afterAll(() => queryClient.clear());
  beforeEach(async () => {
    await secureStorage.clearSession();
    useSessionStore.setState({ status: 'restoring', user: null });
  });

  it('signIn stores tokens securely and exposes only the domain user', async () => {
    mockFetch([
      {
        url: '/auth/login',
        method: 'POST',
        body: { ...userDto, accessToken: 'a1', refreshToken: 'r1' },
      },
    ]);

    const user = await authService.signIn({ username: 'emilys', password: 'pw' });

    expect(user).toEqual({
      id: '1',
      username: 'emilys',
      displayName: 'Emily Johnson',
      avatarUrl: undefined,
    });
    expect(useSessionStore.getState()).toMatchObject({ status: 'authenticated', user });
    await expect(secureStorage.readSession()).resolves.toEqual({
      accessToken: 'a1',
      refreshToken: 'r1',
    });
    expect(JSON.stringify(useSessionStore.getState())).not.toContain('a1'); // no tokens in global state
  });

  it('restoreSession without stored credentials ends unauthenticated', async () => {
    await authService.restoreSession();
    expect(useSessionStore.getState().status).toBe('unauthenticated');
  });

  it('restoreSession refreshes an expired access token transparently', async () => {
    await secureStorage.saveSession({ accessToken: 'expired', refreshToken: 'r1' });
    mockFetch([
      {
        url: '/auth/me',
        respond: ({ init }) =>
          (init.headers as Record<string, string>).Authorization === 'Bearer a2'
            ? { status: 200, body: userDto }
            : { status: 401 },
      },
      { url: '/auth/refresh', method: 'POST', body: { accessToken: 'a2', refreshToken: 'r2' } },
    ]);

    await authService.restoreSession();

    expect(useSessionStore.getState().status).toBe('authenticated');
    await expect(secureStorage.readSession()).resolves.toEqual({
      accessToken: 'a2',
      refreshToken: 'r2',
    });
  });

  it('signs out when the refresh token is rejected', async () => {
    await secureStorage.saveSession({ accessToken: 'expired', refreshToken: 'revoked' });
    mockFetch([
      { url: '/auth/me', status: 401 },
      { url: '/auth/refresh', method: 'POST', status: 401 },
    ]);

    await authService.restoreSession();
    await authService.signOut('session_expired'); // joins the in-flight sign-out

    expect(useSessionStore.getState().status).toBe('unauthenticated');
    await expect(secureStorage.readSession()).resolves.toBeNull();
  });

  it('stays signed in (offline) when the profile cannot be fetched', async () => {
    await secureStorage.saveSession({ accessToken: 'a1', refreshToken: 'r1' });
    mockFetch([]); // network down
    await authService.restoreSession();
    expect(useSessionStore.getState()).toMatchObject({ status: 'authenticated', user: null });
  });

  it('signOut clears credentials and every cached server response', async () => {
    await secureStorage.saveSession({ accessToken: 'a1', refreshToken: 'r1' });
    queryClient.setQueryData(['products'], ['cached']);

    await authService.signOut('user');

    await expect(secureStorage.readSession()).resolves.toBeNull();
    expect(queryClient.getQueryData(['products'])).toBeUndefined();
    expect(useSessionStore.getState().status).toBe('unauthenticated');
  });
});
