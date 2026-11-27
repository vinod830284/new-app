module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@sentry|posthog-react-native|@posthog|react-native-.*)/)',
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
  },
};
