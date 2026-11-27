import { act, screen } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';

import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';

import { useSessionStore } from '../features/auth/model/sessionStore';
import { SplashOverlay } from './SplashOverlay';

const MIN = DEFAULT_REMOTE_CONFIG.splash.minDurationMs;

function renderSplash() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: DEFAULT_REMOTE_CONFIG,
    source: 'default',
  });
  return renderWithProviders(<SplashOverlay />, { queryClient });
}

describe('SplashOverlay', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('stays for the configured minimum time, then leaves once startup is done', async () => {
    useSessionStore.setState({ status: 'unauthenticated', user: null });
    renderSplash();
    expect(screen.getByTestId('splash')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(MIN - 100);
    });
    expect(screen.getByTestId('splash')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(200);
    });
    expect(screen.queryByTestId('splash')).toBeNull();
  });

  it('waits for the session restore, but never longer than its cap', async () => {
    useSessionStore.setState({ status: 'restoring', user: null });
    renderSplash();
    await act(async () => {
      jest.advanceTimersByTime(MIN + 500);
    });
    expect(screen.getByTestId('splash')).toBeOnTheScreen(); // still restoring
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(screen.queryByTestId('splash')).toBeNull(); // capped: the app shows its own state
  });
});
