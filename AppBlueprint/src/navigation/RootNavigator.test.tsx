import { act, screen } from '@testing-library/react-native';
import React from 'react';

import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';

// Session state is driven through the store, exactly as authService does at runtime.
import { useSessionStore } from '../features/auth/model/sessionStore';
import { RootNavigator } from './RootNavigator';

function renderNavigator() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: DEFAULT_REMOTE_CONFIG,
    source: 'default',
  });
  return renderWithProviders(<RootNavigator />, { queryClient });
}

describe('RootNavigator (auth gating)', () => {
  beforeEach(() => {
    mockFetch([{ url: '/products', body: { products: [], total: 0, skip: 0, limit: 20 } }]);
  });

  it('shows a loading state while the session is being restored', () => {
    useSessionStore.setState({ status: 'restoring', user: null });
    renderNavigator();
    expect(screen.getByText('Restoring your session…')).toBeOnTheScreen();
  });

  it('only exposes the login screen to signed-out users', async () => {
    useSessionStore.setState({ status: 'unauthenticated', user: null });
    renderNavigator();
    expect(await screen.findByTestId('login-submit')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-products')).toBeNull();
  });

  it('switches to the main app when the session becomes authenticated, and back on sign-out', async () => {
    useSessionStore.setState({ status: 'unauthenticated', user: null });
    renderNavigator();
    await screen.findByTestId('login-submit');

    act(() => useSessionStore.setState({ status: 'authenticated', user: null }));
    expect(await screen.findByTestId('tab-products')).toBeOnTheScreen();

    act(() => useSessionStore.setState({ status: 'unauthenticated', user: null }));
    expect(await screen.findByTestId('login-submit')).toBeOnTheScreen();
  });
});
