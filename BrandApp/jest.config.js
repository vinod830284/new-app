module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^react-native-quick-crypto$': '<rootDir>/src/test/mocks/reactNativeQuickCrypto.js',
    '^@callstack/liquid-glass$': '<rootDir>/src/test/mocks/liquidGlass.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@sentry|posthog-react-native|@posthog|@noble|react-native-.*)/)',
  ],
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/index.ts',
    '!src/test/**',
    '!src/**/*.types.ts',
  ],
  coverageThreshold: {
    // Thresholds guard the business-critical layers rather than chasing a global %.
    './src/core/appUpdate/': { lines: 90 },
    './src/core/network/': { lines: 80 },
    './src/core/remoteConfig/': { lines: 80 },
    './src/core/database/': { lines: 80 },
    './src/features/catalog/data/': { lines: 90 },
    './src/core/security/': { lines: 85 },
    './src/core/format/': { lines: 90 },
    './src/core/preferences/': { lines: 85 },
    './src/features/auth/data/': { lines: 90 },
    './src/features/auth/model/': { lines: 85 },
    './src/features/seller/data/': { lines: 95 },
    './src/features/seller/model/': { lines: 90 },
    './src/features/catalog/model/': { lines: 90 },
    './src/features/wishlist/data/': { lines: 90 },
    // Money and stock: the strictest gates.
    './src/features/orders/data/': { lines: 95 },
    './src/features/orders/model/': { lines: 95 },
  },
};
