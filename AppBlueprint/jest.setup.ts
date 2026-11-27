/**
 * Global test doubles for native modules. Each mock is the smallest faithful
 * in-memory implementation of the API surface the app uses.
 */
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {
    APP_ENV: 'development',
    API_BASE_URL: 'https://api.test',
    CONFIG_API_URL: 'https://config.test',
    DEEP_LINK_HOST: 'app.test',
    HTTP_TIMEOUT_MS: '1000',
    LOG_LEVEL: 'error',
    POSTHOG_HOST: 'https://posthog.test',
    // Crash reporting is enabled (against the Sentry mock) so tests can assert reporting.
    SENTRY_DSN: 'https://key@sentry.test/1',
  },
}));

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: {
    getBundleId: () => 'com.appblueprint.test',
    getVersion: () => '1.2.0',
    getBuildNumber: () => '42',
  },
}));

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const store = new Map<string, string | number | boolean>();
    return {
      set: (key: string, value: string | number | boolean) => store.set(key, value),
      getString: (key: string) => {
        const value = store.get(key);
        return typeof value === 'string' ? value : undefined;
      },
      remove: (key: string) => store.delete(key),
      clearAll: () => store.clear(),
    };
  },
}));

jest.mock('react-native-keychain', () => {
  const items = new Map<string, { username: string; password: string }>();
  return {
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly' },
    setGenericPassword: jest.fn(
      async (username: string, password: string, options?: { service?: string }) => {
        items.set(options?.service ?? 'default', { username, password });
        return { service: options?.service ?? 'default', storage: 'mock' };
      },
    ),
    getGenericPassword: jest.fn(async (options?: { service?: string }) => {
      const item = items.get(options?.service ?? 'default');
      return item ? { ...item, service: options?.service ?? 'default', storage: 'mock' } : false;
    }),
    resetGenericPassword: jest.fn(async (options?: { service?: string }) =>
      items.delete(options?.service ?? 'default'),
    ),
  };
});

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: (component: unknown) => component,
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  reactNavigationIntegration: () => ({ registerNavigationContainer: jest.fn() }),
}));

jest.mock('posthog-react-native', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    capture: jest.fn(),
    screen: jest.fn(() => Promise.resolve()),
    identify: jest.fn(),
    reset: jest.fn(),
    register: jest.fn(() => Promise.resolve()),
    optIn: jest.fn(() => Promise.resolve()),
    optOut: jest.fn(() => Promise.resolve()),
  })),
}));

// Keep test output readable: silence the app's own structured log lines (they are
// asserted via the crash-reporter mock where relevant) but keep React/library warnings.
const APP_LOG_LINE = /^\[(DEBUG|INFO|WARN|ERROR)\] \[/;
for (const method of ['debug', 'info', 'warn', 'error'] as const) {
  const original = console[method];
  jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
    if (typeof args[0] === 'string' && APP_LOG_LINE.test(args[0])) {
      return;
    }
    original(...args);
  });
}
