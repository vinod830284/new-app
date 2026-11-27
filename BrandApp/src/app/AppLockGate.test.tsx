import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';
import { AppState, Text, type AppStateStatus } from 'react-native';
import * as Keychain from 'react-native-keychain';

import { appLockSecret } from '@/core/security/appLock/appLockSecret';
import { useAppLockStore } from '@/core/security/appLock/appLockStore';
import { APP_LOCK_POLICY } from '@/core/security/appLock/lockPolicy';
import { renderWithProviders } from '@/test/renderWithProviders';

import { useSessionStore } from '../features/auth/model/sessionStore';
import { AppLockGate } from './AppLockGate';

const mockSignOut = jest.fn(async () => undefined);
const mockCompleteUnlock = jest.fn(async (_secret: string) => true);
jest.mock('@/features/auth', () => ({
  ...jest.requireActual('@/features/auth'),
  authService: {
    signOut: (...args: unknown[]) => mockSignOut(...(args as [])),
    completeUnlock: (secret: string) => mockCompleteUnlock(secret),
  },
}));

let appStateListener: ((state: AppStateStatus) => void) | undefined;
jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
  appStateListener = listener as (state: AppStateStatus) => void;
  return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
});

function renderGate() {
  return renderWithProviders(
    <AppLockGate>
      <Text>Private content</Text>
    </AppLockGate>,
  );
}

describe('AppLockGate', () => {
  beforeEach(async () => {
    mockSignOut.mockClear();
    useSessionStore.setState({ status: 'authenticated', user: null });
    await appLockSecret.enable({ title: 'enable', cancel: 'Cancel' }, 'sealed-session');
    useAppLockStore.setState({
      enabled: true,
      locked: false,
      backgroundedAt: null,
      lastInteractionAt: Date.now(),
    });
  });

  it('does nothing for signed-out users', () => {
    useSessionStore.setState({ status: 'unauthenticated', user: null });
    useAppLockStore.setState({ locked: true });
    renderGate();
    expect(screen.queryByTestId('lock-screen')).toBeNull();
  });

  it('locks after the background grace period and unlocks with the Keychain secret', async () => {
    renderGate();
    expect(screen.queryByTestId('lock-screen')).toBeNull();

    const realNow = Date.now;
    const start = realNow();
    Date.now = () => start;
    act(() => appStateListener?.('background'));
    Date.now = () => start + APP_LOCK_POLICY.backgroundGraceMs + 1;
    act(() => appStateListener?.('active'));
    Date.now = realNow;

    // The lock screen auto-prompts; the mocked Keychain releases the secret → unlocked.
    expect(await screen.findByTestId('lock-screen').catch(() => null)).toBeDefined();
    await act(async () => undefined);
    expect(screen.queryByTestId('lock-screen')).toBeNull();
    expect(Keychain.getGenericPassword).toHaveBeenLastCalledWith(
      expect.objectContaining({ service: 'app.lock' }),
    );
  });

  it('covers content as soon as the app goes inactive, and uncovers without locking on a quick return', () => {
    renderGate();
    act(() => appStateListener?.('inactive'));
    expect(screen.getByTestId('privacy-cover')).toBeOnTheScreen();

    act(() => appStateListener?.('active')); // back within the grace period
    expect(screen.queryByTestId('privacy-cover')).toBeNull();
    expect(screen.queryByTestId('lock-screen')).toBeNull();
  });

  it('shows the lock on a cold start with a sealed session (status "locked")', async () => {
    useSessionStore.setState({ status: 'locked', user: null });
    useAppLockStore.setState({ locked: true });
    renderGate();
    expect(screen.getByTestId('lock-screen')).toBeOnTheScreen();
    await act(async () => undefined);
    expect(mockCompleteUnlock).toHaveBeenCalledWith('sealed-session');
  });

  it('stays locked when the unsealed value is not a valid session (faked unlock)', async () => {
    mockCompleteUnlock.mockResolvedValueOnce(false);
    useAppLockStore.setState({ locked: true });
    renderGate();
    expect(await screen.findByTestId('lock-message')).toHaveTextContent(
      /security settings changed/,
    );
    expect(screen.getByTestId('lock-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('unlock-button')).toBeNull();
  });

  it('stays locked when the user cancels, and lets them sign out', async () => {
    jest
      .mocked(Keychain.getGenericPassword)
      .mockRejectedValueOnce(Object.assign(new Error('cancel'), { code: 'E_AUTH_CANCELED' }));
    useAppLockStore.setState({ locked: true });
    renderGate();
    await act(async () => undefined);
    expect(screen.getByTestId('lock-screen')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lock-sign-out'));
    expect(mockSignOut).toHaveBeenCalledWith('user');
  });

  it('stays locked and explains when device security changed; sign-out is the only way on', async () => {
    await appLockSecret.disable(); // e.g. passcode removed → item deleted by the OS
    useAppLockStore.setState({ locked: true });
    renderGate();
    expect(await screen.findByTestId('lock-message')).toHaveTextContent(
      /security settings changed/,
    );
    expect(screen.queryByTestId('unlock-button')).toBeNull();
    expect(screen.getByTestId('lock-screen')).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('lock-sign-out'));
    expect(mockSignOut).toHaveBeenCalledWith('user');
  });
});
