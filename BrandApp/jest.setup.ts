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
    getBundleId: () => 'com.example.test',
    getVersion: () => '1.2.0',
    getBuildNumber: () => '42',
  },
}));

// Native SQLCipher driver is not available in Jest; tests use src/test/sqlJsDatabase.ts.
jest.mock('@op-engineering/op-sqlite', () => ({
  isSQLCipher: jest.fn(() => true),
  open: jest.fn(() => {
    throw new Error('op-sqlite is native-only; use createTestDatabase() in tests');
  }),
}));

// Node provides globalThis.crypto.getRandomValues; the RN polyfill is native-only.
jest.mock('react-native-get-random-values', () => ({}));

// Device locale: an Indian English phone (en-IN, Asia/Kolkata, 12-hour clock, metric).
jest.mock('react-native-localize', () => ({
  getLocales: () => [{ languageCode: 'en', countryCode: 'IN', languageTag: 'en-IN', isRTL: false }],
  getCountry: () => 'IN',
  getTimeZone: () => 'Asia/Kolkata',
  uses24HourClock: () => false,
  usesMetricSystem: () => true,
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
    ACCESSIBLE: {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly',
      WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 'AccessibleWhenPasscodeSetThisDeviceOnly',
    },
    ACCESS_CONTROL: {
      BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE: 'BiometryCurrentSetOrDevicePasscode',
    },
    AUTHENTICATION_TYPE: {
      DEVICE_PASSCODE_OR_BIOMETRICS: 'AuthenticationWithBiometricsDevicePasscode',
    },
    SECURITY_LEVEL: { SECURE_HARDWARE: 'SECURE_HARDWARE' },
    BIOMETRY_TYPE: {
      TOUCH_ID: 'TouchID',
      FACE_ID: 'FaceID',
      OPTIC_ID: 'OpticID',
      FINGERPRINT: 'Fingerprint',
      FACE: 'Face',
      IRIS: 'Iris',
    },
    ERROR_CODE: {
      AUTH_CANCELED: 'E_AUTH_CANCELED',
      AUTH_INVALIDATED: 'E_AUTH_INVALIDATED',
      PASSCODE_NOT_SET: 'E_PASSCODE_NOT_SET',
    },
    canImplyAuthentication: jest.fn(async () => true),
    getSupportedBiometryType: jest.fn(async () => 'FaceID'),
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
    hasGenericPassword: jest.fn(async (options?: { service?: string }) =>
      items.has(options?.service ?? 'default'),
    ),
    resetGenericPassword: jest.fn(async (options?: { service?: string }) =>
      items.delete(options?.service ?? 'default'),
    ),
  };
});

// freeRASP is native-only. Tests drive threats through the listeners captured here.
jest.mock('freerasp-react-native', () => {
  const state: {
    listeners: Record<string, (...args: unknown[]) => void>;
    executionState?: Record<string, () => void>;
  } = { listeners: {} };
  return {
    __state: state,
    talsecStart: jest.fn(async () => undefined),
    setThreatListeners: jest.fn(async (listeners: Record<string, (...args: unknown[]) => void>) => {
      state.listeners = listeners;
    }),
    blockScreenCapture: jest.fn(async () => undefined),
    setRaspExecutionStateListener: jest.fn(async (actions: Record<string, () => void>) => {
      state.executionState = actions;
    }),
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

// Real translations in tests, so assertions read the same English the app shows.
require('./src/core/i18n/i18n');

// Native photo picker: tests drive results via mockResolvedValueOnce.
jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(async () => ({ didCancel: true })),
  launchCamera: jest.fn(async () => ({ didCancel: true })),
}));
