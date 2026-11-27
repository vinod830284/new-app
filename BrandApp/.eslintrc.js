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

/** Formatting must go through core/format (driven by the user's preferences). */
const NO_ADHOC_FORMATTING = [
  {
    selector: "Identifier[name='Intl']",
    message: 'Use useFormatters() from @/core/format — never Intl directly (preferences, time zone, caching).',
  },
  {
    selector: 'CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]',
    message: 'Use useFormatters() from @/core/format — never toLocale*String().',
  },
];

/** Every user-facing string comes from i18n so the app can be translated without code changes. */
const NO_HARDCODED_UI_TEXT = [
  {
    selector: 'JSXText[value=/[A-Za-z]/]',
    message: 'User-facing text must come from i18n: t("…").',
  },
  {
    selector:
      'JSXAttribute[name.name=/^(title|label|message|placeholder|accessibilityLabel|accessibilityHint)$/] > Literal[value=/[A-Za-z]/]',
    message: 'User-facing text must come from i18n: t("…").',
  },
  {
    selector:
      'JSXAttribute[name.name=/^(title|label|message|placeholder|accessibilityLabel|accessibilityHint)$/] TemplateElement[value.raw=/[A-Za-z]/]',
    message: 'User-facing text must come from i18n: t("…", { … }).',
  },
  {
    // Template strings rendered as children, e.g. {`Hi, ${name}`}
    selector:
      'JSXElement > JSXExpressionContainer TemplateElement[value.raw=/[A-Za-z]/]:not(JSXAttribute TemplateElement)',
    message: 'User-facing text must come from i18n: t("…", { … }).',
  },
];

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
    'no-restricted-syntax': ['error', ...NO_ADHOC_FORMATTING],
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
                group: ['@/core/network/*', '@/core/database/*', '**/api/*', '**/data', '**/data/*'],
                message:
                  'UI components must use feature hooks, not API/data modules, the database or the HTTP client.',
              },
            ],
          },
        ],
      },
    },
    {
      // shared/ui matches BOTH overrides above; ESLint overrides REPLACE (not merge) a rule's options,
      // so this one must carry both pattern sets (Phase 8 audit H3: the feature boundary was lost).
      files: ['src/shared/ui/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['@/features/*', '@/features/**', '@/navigation/*', '@/app/*'],
                message: 'core/ and shared/ must not depend on features, navigation or app.',
              },
              {
                group: ['@/core/network/*', '@/core/database/*', '**/api/*', '**/data', '**/data/*'],
                message:
                  'UI components must use feature hooks, not API/data modules, the database or the HTTP client.',
              },
            ],
          },
        ],
      },
    },
    {
      // Type-aware: an un-awaited promise is a silently swallowed error. Handle it, await it, or
      // mark it deliberately with `void` / runSafely (AGENTS.md).
      files: ['src/**/*.ts', 'src/**/*.tsx'],
      parserOptions: { project: './tsconfig.json', tsconfigRootDir: __dirname },
      rules: { '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: true }] },
    },
    {
      // The logger is the only module allowed to touch the console.
      files: ['src/core/monitoring/logger.ts', 'scripts/**', 'mock-server/**', 'jest.setup.ts'],
      rules: { 'no-console': 'off' },
    },
    {
      files: ['src/**/*.tsx'],
      excludedFiles: ['**/*.test.tsx'],
      rules: { 'no-restricted-syntax': ['error', ...NO_ADHOC_FORMATTING, ...NO_HARDCODED_UI_TEXT] },
    },
    {
      // The formatting engine is the one place allowed to use Intl.
      files: ['src/core/format/**'],
      rules: { 'no-restricted-syntax': 'off' },
    },
    {
      files: ['**/*.test.ts', '**/*.test.tsx', 'jest.setup.ts', 'src/test/**'],
      env: { jest: true },
      rules: { 'no-restricted-imports': 'off' },
    },
  ],
};
