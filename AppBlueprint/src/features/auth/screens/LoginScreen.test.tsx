import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { mockFetch } from '@/test/mockFetch';
import { renderWithProviders } from '@/test/renderWithProviders';

import { useSessionStore } from '../model/sessionStore';
import { LoginScreen } from './LoginScreen';

describe('LoginScreen', () => {
  beforeEach(() => useSessionStore.setState({ status: 'unauthenticated', user: null }));

  it('validates required fields before calling the API', () => {
    const fetchMock = mockFetch([]);
    renderWithProviders(<LoginScreen />);

    fireEvent.press(screen.getByTestId('login-submit'));

    expect(screen.getByText('Enter your username')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a credentials error for a rejected login', async () => {
    mockFetch([
      { url: '/auth/login', method: 'POST', status: 400, body: { message: 'Invalid credentials' } },
    ]);
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByTestId('login-username'), 'emilys');
    fireEvent.changeText(screen.getByTestId('login-password'), 'wrong');
    fireEvent.press(screen.getByTestId('login-submit'));

    expect(await screen.findByText('Incorrect username or password.')).toBeOnTheScreen();
    expect(useSessionStore.getState().status).toBe('unauthenticated');
  });

  it('authenticates the session on success', async () => {
    mockFetch([
      {
        url: '/auth/login',
        method: 'POST',
        body: {
          id: 1,
          username: 'emilys',
          firstName: 'Emily',
          lastName: 'J',
          accessToken: 'a',
          refreshToken: 'r',
        },
      },
    ]);
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByTestId('login-username'), 'emilys');
    fireEvent.changeText(screen.getByTestId('login-password'), 'emilyspass');
    fireEvent.press(screen.getByTestId('login-submit'));

    await waitFor(() => expect(useSessionStore.getState().status).toBe('authenticated'));
    expect(screen.queryByTestId('login-error')).toBeNull();
  });
});
