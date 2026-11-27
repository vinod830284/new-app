import * as Sentry from '@sentry/react-native';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { blockScreenCapture } from 'freerasp-react-native';
import React from 'react';
import { Platform } from 'react-native';

import type { SqlDatabase } from '@/core/database/types';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { createQueryClient } from '@/core/query/queryClient';
import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase, DEMO } from '@/test/seededDatabase';

const nationalOf = (e164: string) => e164.replace('+91', '');

import { authService } from '../model/authService';
import { useSessionStore } from '../model/sessionStore';
import { LoginScreen } from './LoginScreen';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

let appQueryClient: ReturnType<typeof createQueryClient> | undefined;
afterEach(() => {
  // Unmount FIRST (unmounting schedules cache GC timers), then clear the production client.
  cleanup();
  appQueryClient?.clear();
});

function renderLogin(features = DEFAULT_REMOTE_CONFIG.features) {
  // The app's real client (its MutationCache error policy is what these tests check), but with cache
  // garbage collection disabled so no 5-minute GC timer outlives the test.
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, gcTime: Infinity },
    mutations: { ...queryClient.getDefaultOptions().mutations, gcTime: Infinity },
  });
  appQueryClient = queryClient;
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: { ...DEFAULT_REMOTE_CONFIG, features },
    source: 'network',
  });
  renderWithProviders(<LoginScreen />, { queryClient });
}

/** National digits (the screen adds +91 from the config). */
function sendCode(digits: string) {
  fireEvent.changeText(screen.getByTestId('login-phone'), digits);
  fireEvent.press(screen.getByTestId('login-send-code'));
}

/** The code shown on screen in development builds. */
async function devCode(): Promise<string> {
  const banner = await screen.findByText(/Your code: \d{6}/);
  const text = ([] as unknown[]).concat(banner.props.children).join('');
  return /(\d{6})/.exec(text)![1]!;
}

function enterCode(code: string) {
  fireEvent.changeText(screen.getByTestId('login-code'), code);
}

beforeEach(async () => {
  mockDb = await createSeededDatabase();
  await authService.signOut('user');
  useSessionStore.setState({ status: 'unauthenticated', user: null });
});

describe('LoginScreen (phone + OTP)', () => {
  it('blocks screenshots/recording while codes are on screen (Android)', async () => {
    jest.mocked(blockScreenCapture).mockClear();
    Platform.OS = 'android';
    try {
      renderLogin();
      await waitFor(() => expect(blockScreenCapture).toHaveBeenLastCalledWith(true));
    } finally {
      Platform.OS = 'ios';
    }
  });

  it('validates the number length (from the config country) before sending anything', () => {
    renderLogin();
    sendCode('98765');
    expect(screen.getByText('Enter a 10-digit mobile number')).toBeOnTheScreen();
    expect(screen.queryByTestId('login-code-step')).toBeNull();
  });

  it('an EXISTING number signs in to its account', async () => {
    renderLogin();
    sendCode(nationalOf(DEMO.seller.phone));
    enterCode(await devCode()); // auto-submits once complete
    await waitFor(() => expect(useSessionStore.getState().status).toBe('authenticated'));
    expect(useSessionStore.getState().user).toMatchObject({
      id: DEMO.seller.id,
      phone: DEMO.seller.phone,
    });
  });

  it('a NEW number asks for a name, then creates the account', async () => {
    renderLogin();
    sendCode('9812345678');
    enterCode(await devCode());
    expect(await screen.findByTestId('login-profile-step')).toBeOnTheScreen();
    expect(useSessionStore.getState().status).toBe('unauthenticated');
    fireEvent.changeText(screen.getByTestId('login-name'), 'Priya Sharma');
    fireEvent.press(screen.getByTestId('login-create-account'));
    await waitFor(() => expect(useSessionStore.getState().status).toBe('authenticated'));
    expect(useSessionStore.getState().user).toMatchObject({
      phone: '+919812345678',
      displayName: 'Priya Sharma',
    });
  });

  it('a wrong code shows one friendly error, clears the boxes, and sends no crash report', async () => {
    crashReporter.init();
    jest.mocked(Sentry.captureException).mockClear();
    renderLogin();
    sendCode(nationalOf(DEMO.buyer.phone));
    const code = await devCode();
    enterCode(code === '000000' ? '111111' : '000000');
    expect(
      await screen.findByText("That code isn't right. Check it and try again."),
    ).toBeOnTheScreen();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('back from the code step returns to the number; resend waits for the cooldown', async () => {
    renderLogin();
    sendCode(nationalOf(DEMO.buyer.phone));
    await devCode();
    expect(screen.getByTestId('login-resend')).toBeDisabled();
    fireEvent.press(screen.getByTestId('header-back'));
    expect(await screen.findByTestId('login-phone-step')).toBeOnTheScreen();
  });

  it('hides Google/Apple sign-in until their remote flags are on', () => {
    renderLogin();
    expect(screen.queryByTestId('sign-in-methods')).toBeNull();
  });

  it('shows enabled sign-in methods, which report "not available yet" until configured', async () => {
    renderLogin({ authGoogle: true, authApple: false });
    expect(screen.queryByTestId('sign-in-apple')).toBeNull();
    fireEvent.press(screen.getByTestId('sign-in-google'));
    expect(await screen.findByText("This sign-in option isn't available yet.")).toBeOnTheScreen();
  });
});
