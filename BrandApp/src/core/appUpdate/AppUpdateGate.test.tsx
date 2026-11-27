import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';
import { Linking, Text } from 'react-native';

import { kvStorage, StorageKeys } from '@/core/storage/kvStorage';
import { mockFetch } from '@/test/mockFetch';
import { renderWithProviders } from '@/test/renderWithProviders';

import { AppUpdateGate } from './AppUpdateGate';

// Installed version is 1.2.0 (see jest.setup.ts → react-native-device-info mock).
function configWith(minimumVersion: string, latestVersion: string) {
  const rule = {
    minimumVersion,
    latestVersion,
    storeUrl: 'https://apps.apple.com/app/id0000000000/app',
  };
  return { schemaVersion: 2, update: { ios: rule, android: rule } };
}

function renderGate() {
  return renderWithProviders(
    <AppUpdateGate>
      <Text>App content</Text>
    </AppUpdateGate>,
  );
}

describe('AppUpdateGate (backend-controlled force update)', () => {
  beforeEach(() => kvStorage.remove(StorageKeys.remoteConfig));

  it('blocks the app when installed version < backend minimum', async () => {
    mockFetch([{ url: '/v1/app-config', body: configWith('2.0.0', '2.0.0') }]);
    renderGate();
    expect(await screen.findByTestId('force-update-screen')).toBeOnTheScreen();
    expect(screen.queryByText('App content')).toBeNull();
  });

  it('opens the platform store from the force-update screen', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockFetch([{ url: '/v1/app-config', body: configWith('2.0.0', '2.0.0') }]);
    renderGate();
    fireEvent.press(await screen.findByTestId('force-update-button'));
    expect(openURL).toHaveBeenCalledWith('https://apps.apple.com/app/id0000000000/app');
  });

  it('shows a dismissible soft-update banner when a newer version exists', async () => {
    mockFetch([{ url: '/v1/app-config', body: configWith('1.0.0', '1.5.0') }]);
    renderGate();
    expect(await screen.findByTestId('soft-update-banner')).toBeOnTheScreen();
    expect(screen.getByText('App content')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Dismiss update banner'));
    expect(screen.queryByTestId('soft-update-banner')).toBeNull();
  });

  it('lets the user in when the config service is unreachable and nothing is cached', async () => {
    mockFetch([]); // every request fails with a network error
    renderGate();
    expect(await screen.findByText('App content')).toBeOnTheScreen();
  });

  it('still enforces the last known minimum version while offline', async () => {
    kvStorage.setJson(StorageKeys.remoteConfig, {
      ...configWith('9.0.0', '9.0.0'),
      features: { authPhoneOtp: false, authGoogle: false, authApple: false },
      killSwitches: { checkout: false, sellerOnboarding: false },
    });
    mockFetch([]);
    renderGate();
    expect(await screen.findByTestId('force-update-screen')).toBeOnTheScreen();
  });
});
