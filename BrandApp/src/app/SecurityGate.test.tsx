import { screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { useSecurityStore } from '@/core/security/securityStore';
import type { Threat } from '@/core/security/threatPolicy';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';

import { SecurityGate } from './SecurityGate';

function renderGate(
  detected: Threat[],
  blockCompromisedDevices = true,
  source: 'network' | 'cache' | 'default' = 'network',
) {
  useSecurityStore.setState({ detected });
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: { ...DEFAULT_REMOTE_CONFIG, security: { blockCompromisedDevices } },
    source,
  });
  renderWithProviders(
    <SecurityGate>
      <Text>App</Text>
    </SecurityGate>,
    { queryClient },
  );
}

describe('SecurityGate', () => {
  it('lets a clean device through', () => {
    renderGate([]);
    expect(screen.getByText('App')).toBeOnTheScreen();
  });

  it('blocks a rooted/jailbroken device with no way past the screen', () => {
    renderGate(['privilegedAccess']);
    expect(screen.getByTestId('device-not-secure')).toBeOnTheScreen();
    expect(screen.queryByText('App')).toBeNull();
  });

  it('does not reveal which check failed', () => {
    renderGate(['hooks']);
    expect(screen.queryByText(/hook|frida/i)).toBeNull();
  });

  it('stops blocking when the remote kill switch is turned off (fresh network config)', () => {
    renderGate(['privilegedAccess'], false, 'network');
    expect(screen.getByText('App')).toBeOnTheScreen();
  });

  it('ignores a kill switch that only exists in the cached config (editable on a rooted device)', () => {
    renderGate(['privilegedAccess'], false, 'cache');
    expect(screen.getByTestId('device-not-secure')).toBeOnTheScreen();
  });
});
