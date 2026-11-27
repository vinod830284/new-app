/**
 * Lint rules double as architecture guard-rails. The `no-restricted-imports`
 * overrides encode the dependency direction documented in docs/ARCHITECTURE.md:
 *
 *   app → navigation → features → core / shared
 *   core → shared        (core never imports features)
 *   shared → (nothing app-specific)
 */
const FEATURE_DEEP_IMPORT = {
  group: ['@/features/*/*'],
  message:
    'Import other features only through their public API (`@/features/<name>`), never their internals.',
};

module.exports = {
  root: true,
  extends: ['@react-native'],
  ignorePatterns: ['node_modules/', 'android/', 'ios/', 'coverage/', 'vendor/'],
  rules: {
    'no-console': 'error',
    'no-restricted-imports': ['error', { patterns: [FEATURE_DEEP_IMPORT] }],
    'react-hooks/exhaustive-deps': 'error',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
    ],
    'react-native/no-inline-styles': 'error',
  },
  overrides: [
    {
      // Infrastructure and design-system code must stay feature-agnostic.
      files: ['src/core/**', 'src/shared/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['@/features/*', '@/features/**', '@/navigation/*', '@/app/*'],
                message: 'core/ and shared/ must not depend on features, navigation or app.',
              },
            ],
          },
        ],
      },
    },
    {
      // UI never talks to the network directly — go through a feature api/ + hook.
      files: ['src/**/screens/**', 'src/**/components/**', 'src/shared/ui/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              FEATURE_DEEP_IMPORT,
              {
                group: ['@/core/network/*', '**/api/*'],
                message:
                  'UI components must use feature hooks, not API modules or the HTTP client.',
              },
            ],
          },
        ],
      },
    },
    {
      // The logger is the only module allowed to touch the console.
      files: ['src/core/monitoring/logger.ts', 'scripts/**', 'mock-server/**', 'jest.setup.ts'],
      rules: { 'no-console': 'off' },
    },
    {
      files: ['**/*.test.ts', '**/*.test.tsx', 'jest.setup.ts', 'src/test/**'],
      env: { jest: true },
      rules: { 'no-restricted-imports': 'off' },
    },
  ],
};
