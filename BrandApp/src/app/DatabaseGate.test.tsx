import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { renderWithProviders } from '@/test/renderWithProviders';

import { DatabaseGate } from './DatabaseGate';
import { prepareLocalData } from './localData';

jest.mock('./localData', () => ({ prepareLocalData: jest.fn() }));
const prepare = jest.mocked(prepareLocalData);

describe('DatabaseGate', () => {
  it('renders the app once local data is ready', async () => {
    prepare.mockResolvedValue(true);
    renderWithProviders(
      <DatabaseGate>
        <Text>App</Text>
      </DatabaseGate>,
    );
    expect(screen.getByText('Preparing secure storage…')).toBeOnTheScreen();
    expect(await screen.findByText('App')).toBeOnTheScreen();
  });

  it('blocks the app and lets the user retry when secure storage fails', async () => {
    prepare.mockRejectedValueOnce(new Error('keychain locked')).mockResolvedValueOnce(true);
    renderWithProviders(
      <DatabaseGate>
        <Text>App</Text>
      </DatabaseGate>,
    );
    expect(await screen.findByText('Secure storage unavailable')).toBeOnTheScreen();
    expect(screen.queryByText('App')).toBeNull();
    fireEvent.press(screen.getByTestId('retry-button'));
    expect(await screen.findByText('App')).toBeOnTheScreen();
  });
});
