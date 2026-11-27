import * as Sentry from '@sentry/react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { crashReporter } from '@/core/monitoring/crashReporter';

import { ErrorBoundary } from './ErrorBoundary';

let shouldThrow = true;
function Flaky() {
  if (shouldThrow) {
    throw new Error('render failure');
  }
  return <Text>Recovered</Text>;
}

describe('ErrorBoundary', () => {
  beforeAll(() => crashReporter.init()); // SENTRY_DSN is set in jest.setup.ts
  beforeEach(() => {
    shouldThrow = true;
    jest.spyOn(console, 'error').mockImplementation(() => undefined); // React logs caught errors
  });

  it('renders a fallback instead of crashing and reports the error with its boundary name', () => {
    render(
      <ErrorBoundary name="ProductList">
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-state')).toBeOnTheScreen();
    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'render failure' }),
      expect.objectContaining({ tags: { boundary: 'ProductList' } }),
    );
  });

  it('recovers when the user retries', () => {
    render(
      <ErrorBoundary name="ProductList">
        <Flaky />
      </ErrorBoundary>,
    );
    shouldThrow = false;
    fireEvent.press(screen.getByTestId('retry-button'));
    expect(screen.getByText('Recovered')).toBeOnTheScreen();
  });
});
