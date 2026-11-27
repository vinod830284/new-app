# React Native Production Blueprint — Project Generation Prompt

> How to use: copy everything below the line into your AI coding assistant (Claude Code, Cursor, etc.)
> from an EMPTY folder. Fill in the `PROJECT INPUTS` block first. Everything else stays as-is.

---

You are a Staff React Native engineer. Create a new **React Native CLI (bare, NOT Expo)** application that
would score **9+/10** in a senior production-readiness audit covering architecture, maintainability,
scalability, React/RN practices, TypeScript, state management, performance, security, reliability,
testing, dependencies, and developer experience. Build working code, not stubs. Keep it simple:
no abstraction without a concrete reason.

## PROJECT INPUTS
- App name (PascalCase, used for `npx @react-native-community/cli init`): `{{AppName}}`
- Base bundle id / application id: `{{com.company.app}}`
- Deep-link scheme: `{{appscheme}}`  · Universal/App-link host: `{{app.example.com}}`
- Product API base URL: `{{https://api.example.com}}`
- App-config (force update / flags) API base URL: `{{https://config.example.com}}`
- Initial features (each becomes a vertical slice): `{{auth, <feature-1>, <feature-2>, settings}}`
- Crash reporting vendor: `{{Sentry}}` · Analytics vendor: `{{PostHog}}` (both behind facades)

## 0. Ground rules
1. Scaffold with `npx @react-native-community/cli@latest init {{AppName}}`. Use the versions it installs.
   Before using any library API, **read the installed package's type definitions/README in node_modules**
   instead of relying on memory, because APIs change between majors.
2. Install libraries with npm, then verify: `npx tsc --noEmit`, `npx eslint .`, `npx jest` must all pass
   before you finish. Jest does NOT prove the app bundles (it loads CommonJS builds), so also run
   `npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output /tmp/x.bundle`
   and attempt `cd android && SENTRY_DISABLE_AUTO_UPLOAD=true ./gradlew assembleStagingRelease`.
   Known pitfalls: Zod 4 needs `@babel/plugin-transform-export-namespace-from` in `babel.config.js`;
   `-keepresources` is NOT an R8 rule — keep `build_config_package` via `res/raw/keep.xml` (`tools:keep`).
3. Never claim something works that you did not run. Record anything unverified in `docs/PRODUCTION_READINESS.md`.
4. TypeScript strict + `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`. Zero `any`.
   Zero `console.*` outside the logger. Zero inline styles. Path alias `@/*` → `src/*`
   (tsconfig `paths` + `babel-plugin-module-resolver` + Jest `moduleNameMapper`).

## 1. Stack (use these unless a stated reason forbids it)
React Navigation 7 (native-stack + bottom-tabs) · TanStack Query 5 (server state) · Zustand 5 (small client
stores) · Zod (all runtime validation) · react-native-keychain (tokens) · react-native-mmkv (non-sensitive
persistence) · @sentry/react-native · posthog-react-native · react-native-config · react-native-device-info ·
@react-native-community/netinfo · react-native-safe-area-context · Jest + @testing-library/react-native ·
Maestro (E2E). Remove unused template dependencies.

## 2. Folder structure (create exactly this)
```
index.js                      # calls bootstrap() FIRST, then require('./src/app/App')
src/
  app/          App.tsx (composition root), bootstrap.ts, OfflineBanner.tsx
  navigation/   types.ts (all ParamLists + global RootParamList), RootNavigator.tsx, MainTabs.tsx,
                routes.tsx (route adapters), linking.ts, navigationRef.ts,
                useNavigationTelemetry.ts, notificationRouting.ts
  features/<name>/
                api/        <name>Api.ts — DTO zod schemas + mappers → domain types (DTOs never leave this file)
                model/      types.ts (domain), stores/services, constants
                hooks/      query-key factory + useQuery/useMutation hooks
                components/ feature UI
                screens/    screens (receive navigation as callbacks/props)
                index.ts    PUBLIC API — the only import path for other modules
  core/
    config/        env.ts (zod-validated react-native-config), appInfo.ts (version/build/release id)
    network/       httpClient.ts, clients.ts (one client per backend), networkStatus.ts
    query/         queryClient.ts (retry policy, central error logging, AppState focus)
    storage/       secureStorage.ts (Keychain), kvStorage.ts (MMKV + zustand adapter)
    monitoring/    crashReporter.ts (facade), logger.ts, redact.ts
    analytics/     analytics.ts (facade + adapters), events.ts (typed tracking plan)
    errors/        AppError.ts, userMessage.ts, ErrorBoundary.tsx, globalErrorHandlers.ts
    remoteConfig/  remoteConfig.schema.ts, remoteConfigService.ts, useRemoteConfig.ts
    appUpdate/     version.ts, evaluateUpdate.ts, AppUpdateGate.tsx, ForceUpdateScreen.tsx,
                   SoftUpdateBanner.tsx, openStore.ts
  shared/
    theme/  tokens.ts (palette, semantic light/dark colors, spacing, radius, typography), useTheme.ts
    ui/     AppText, Button, TextField, Screen, LoadingState, ErrorState, EmptyState, Banner (accessible)
    hooks/  generic hooks only    utils/ pure helpers
  test/     renderWithProviders.tsx, mockFetch.ts
docs/  ARCHITECTURE.md, PRODUCTION_READINESS.md, RELEASE.md, adr/000X-*.md
scripts/ check-release-env.js, sync-native-version.js
mock-server/ server.js + app-config.json (local app-config backend)
e2e/maestro/ critical-path flows
.github/ workflows/ci.yml, dependabot.yml, pull_request_template.md
AGENTS.md (+ CLAUDE.md → @AGENTS.md), README.md, .env.example, .env.{development,qa,staging,production}, .nvmrc
```

## 3. Architecture rules (enforce with ESLint `no-restricted-imports` overrides)
- Dependency direction: `app → navigation → features → core → shared`.
- `core/**` and `shared/**` must not import `@/features/*`, `@/navigation/*`, `@/app/*`.
- Nobody imports `@/features/<x>/<internal>`; only `@/features/<x>` (index.ts).
- `**/screens/**`, `**/components/**`, `shared/ui/**` must not import `@/core/network/*` or `**/api/*`.
- `no-console: error` (except logger/scripts), `@typescript-eslint/no-explicit-any: error`,
  `react-hooks/exhaustive-deps: error`, `react-native/no-inline-styles: error`.
- Prove the boundary rules fire with a throwaway violating file, then delete it.
- Dependency inversion: `httpClient` exposes `configureHttpAuth({getAccessToken, refreshAccessToken,
  onSessionExpired})`; the auth feature registers it at bootstrap. core never imports auth.
- Screens are navigation-agnostic; `navigation/routes.tsx` adapts params → validated props and
  navigation actions → callbacks, and wraps every route in `withScreenErrorBoundary` **at module scope**.

## 4. Data layer requirements
- `httpClient`: base URL + query builder; JSON; per-request timeout via AbortController combined with the
  caller's `signal`; bearer injection; **single-flight refresh on 401** (concurrent 401s → one refresh →
  each request retried once → `onSessionExpired` if refresh fails); every failure mapped to
  `AppError{kind: network|timeout|cancelled|unauthorized|forbidden|not_found|validation|server|unknown, status}`;
  **every response validated with a zod schema** (log validation issue paths, never payloads).
  Retries are NOT done in httpClient.
- Query client: retry only `isRetryable` errors (network/timeout/5xx) max 2 with exponential backoff;
  `QueryCache`/`MutationCache` `onError` log centrally (expected errors → warn breadcrumb, unexpected → report);
  `focusManager` wired to `AppState`; `onlineManager` wired to NetInfo.
- Query-key factories per feature; derived data via `select`/`useMemo`, never stored.
- Pagination with `useInfiniteQuery`; request only needed fields; cancellation via `signal`.
- User-facing messages come from `toUserMessage(error)` (never raw server/exception text).

## 5. State & auth
- Session store (Zustand): `status: 'restoring'|'authenticated'|'unauthenticated'`, `user` — **no tokens**.
  Narrow selector hooks exported.
- `authService`: `install()`, `restoreSession()` (Keychain → `/me`; unauthorized → signed out; offline →
  stay signed in), `signIn()`, idempotent `signOut(reason)` that clears Keychain, `queryClient.clear()`,
  `analytics.reset()`, `crashReporter.setUser(null)`.
- Tokens in Keychain with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, parsed with zod on read.
- Preferences (e.g. analytics consent) in a Zustand `persist` store on MMKV.
- Auth gating in RootNavigator by rendering different screen sets; `restoring` shows a loading state.

## 6. Mandatory production capabilities (all must be implemented and wired, not just installed)
1. **Crash reporting**: facade over Sentry, initialized in `bootstrap()` before anything else; `enableNative`,
   native crash handling, app-hang tracking; `release = <bundleId>@<version>+<build>`, `dist = build`,
   `environment = APP_ENV`; `sendDefaultPii:false`; `beforeSend`/`beforeBreadcrumb` redaction; opaque user id
   only; navigation integration registered in `NavigationContainer.onReady`; `metro.config.js` wrapped with
   `withSentryConfig`; Android `sentry.gradle` applied; iOS bundle phase wrapped with `sentry-xcode.sh` +
   "Upload Debug Symbols to Sentry" phase.
2. **Analytics**: facade with PostHog adapter (dev: debug-log adapter; no key: noop). Typed tracking plan
   `events.ts` (`object_action` snake_case, no PII). Screen views tracked ONCE centrally from navigation state.
   App lifecycle events enabled. Super-properties `environment`, `release`. `identify(opaqueId)`, `reset()`
   on logout, consent toggle in Settings → `optIn/optOut`. Analytics failures never break flows.
3. **Error boundaries**: class `ErrorBoundary` (root + per-screen) reporting `componentStack` with a `boundary`
   tag, fallback UI with retry/reset.
4. **Global error handling**: chain `ErrorUtils.setGlobalHandler` (log + delegate to previous/Sentry);
   unhandled rejections via Sentry's default integration; `runSafely(promise, name)` helper replacing
   floating promises; central query/mutation error handling.
5. **Backend-controlled force update**: `GET /v1/app-config` (zod schema, `schemaVersion`) with per-platform
   `minimumVersion`, `latestVersion`, `storeUrl`, optional `message`. Resolution network → last-known-good MMKV
   cache → bundled defaults (fail open). Cached config applied synchronously on launch (`initialData` with
   `initialDataUpdatedAt: 0`), re-fetched on foreground. Pure `evaluateUpdate()` → `force | soft | none`
   using semantic version comparison. `AppUpdateGate` wraps the navigator: blocking `ForceUpdateScreen`,
   dismissible `SoftUpdateBanner` overlay. 5s timeout on the config client. Analytics on shown/clicked.
6. **Production logging**: `createLogger(scope)`; levels debug/info/warn/error with `LOG_LEVEL` per env;
   console output only in `__DEV__`; warn/error → breadcrumbs; error → crash report (opt-out `report:false`);
   all payloads redacted (keys: password/secret/token/authorization/cookie/otp/pin/cvv/card; bearer/JWT values).
7. **Environment management**: `.env.{development,qa,staging,production}` (public values only) + `.env.example`
   documenting the contract; zod-validated `env.ts` failing fast; Android product flavors
   `dev/qa/staging/prod` with `applicationIdSuffix`, per-flavor `app_name` and `deepLinkHost` placeholder,
   `envConfigFiles` mapping, `resValue build_config_package`; iOS Podfile `post_install` ENVFILE mapping per
   build configuration; `scripts/check-release-env.js` blocking staging/prod without DSN/keys, non-HTTPS
   URLs or debug logging.
8. **Remote config / feature control**: typed `features` flags and `killSwitches` in the same app-config,
   hooks `useFeatureFlag(name)` / `useKillSwitch(name)`; demonstrate one flag and one kill switch in a feature.
9. **Release & version tracking**: `package.json` version is the single source of truth (Gradle reads it;
   `sync-native-version.js` writes iOS); versionCode via `-PversionCode` from CI; release signing from
   gradle properties/CI secrets with prod release builds **blocked** without the upload key (check
   `gradle.startParameter.taskNames`, not the whole task graph); R8 + resource shrinking enabled with keep
   rules for react-native-config; app version/build/env visible in Settings.
10. **Deep links & push**: React Navigation `linking` with `filter` allow-listing only our scheme and exact
    HTTPS host; defensive param parsing + zod re-validation in route adapters (invalid → friendly screen);
    Android intent filters (scheme + autoVerify https), iOS `CFBundleURLTypes`. Push: provider-agnostic
    `notificationRouting.ts` validating payloads with a zod discriminated union → internal deep link
    (never open arbitrary URLs). Document that the FCM/APNs provider needs project credentials.
11. **Offline**: NetInfo → `onlineManager`, offline banner overlay, queries pause/resume.

## 7. React / RN / performance practices
- No unnecessary `useEffect` (no derived state in effects; effects only for external sync with cleanup).
- `memo` only where measurable (list rows) with stable callbacks; module-level `keyExtractor`/`getItemLayout`.
- FlatList: fixed row height + `getItemLayout`, `initialNumToRender`, `maxToRenderPerBatch`, `windowSize`,
  `removeClippedSubviews` on Android, guarded `onEndReached`, pull-to-refresh, empty/footer components.
- Every screen: loading, empty, error-with-retry, offline. Debounce search with timer cleanup.
- Intl formatters created once at module scope. Images sized explicitly.
- Accessibility: roles, labels, states, `accessibilityLiveRegion` for errors, `maxFontSizeMultiplier`.
- React 19: `ref` as a prop (no `forwardRef`). Dark mode via semantic tokens + `useColorScheme`.

## 8. Testing (protect behavior, not percentages)
- `jest.setup.ts`: in-memory mocks for MMKV, Keychain, Sentry, PostHog, device-info, react-native-config
  (with a test DSN), NetInfo and safe-area mocks; silence only the app's own log lines.
- Test helpers: `renderWithProviders` (fresh QueryClient, `retry:false`, `gcTime: Infinity` for queries AND
  mutations to avoid open handles), `mockFetch` routing helper.
- Required tests: version compare + `evaluateUpdate` (exhaustive), `AppUpdateGate` (force, soft+dismiss,
  offline cache enforcement, unreachable config, store opening), `httpClient` (schema validation, status
  mapping, network error, timeout, bearer header, single-flight refresh with 3 concurrent 401s, expiry,
  unauthenticated calls), redaction, remote-config fallbacks, env parsing, retry policy, ErrorBoundary
  (report + recover), authService (sign-in stores tokens & no tokens in store, restore with refresh, revoked
  refresh, offline restore, sign-out clears cache), login screen (validation, wrong credentials, success),
  list screen (data, empty, error→retry, flag hides search), detail screen (data, kill switch, 404),
  RootNavigator auth gating integration, deep-link allow-list & param parsing, push payload routing.
- Coverage thresholds per critical directory (appUpdate ≥90%, network ≥80%, remoteConfig ≥80%).
- Maestro flows: login→browse→detail→logout, invalid login, deep link.
- Run the whole suite; fix any "did not exit" warnings before finishing.

## 9. CI, docs, DX
- GitHub Actions: Node from `.nvmrc`; `npm ci`, typecheck, lint, `prettier --check`, `jest --ci --coverage`,
  `npm audit --omit=dev`; Android job building a signed release with env injection from GitHub Environments,
  `check-release-env.js`, Sentry upload via `SENTRY_AUTH_TOKEN`, `-PversionCode=${{ github.run_number }}`.
- Dependabot (group react-native packages). PR template with a production checklist.
- Scripts: `validate`, `test:ci`, `e2e`, `mock:config`, `android:reverse`, `env:check`, `version:sync`,
  `release:android`, per-flavor `android:*`.
- `docs/ARCHITECTURE.md` (layers table, state ownership table, startup sequence, force-update flow,
  "adding a feature" checklist, scaling notes), `docs/RELEASE.md`, ADRs (CLI vs Expo, state management,
  observability facades, OTA strategy), `AGENTS.md` with the non-negotiable rules above.
- `docs/PRODUCTION_READINESS.md`: the mandatory checklist table
  `Requirement | Status (✅/⚠️/❌/N/A) | Evidence (file paths) | Severity | Recommendation` plus an honest
  "Known gaps" section (e.g. iOS QA/Staging build configurations, associated domains entitlement, push
  provider credentials, certificate pinning, iOS CI). Do not mark anything ✅ that is not wired and tested.

## 10. Definition of done
- [ ] `npx tsc --noEmit`, `npx eslint .`, `npx prettier --check "src/**/*.{ts,tsx}"`, `npx jest --ci --coverage` all green
- [ ] Android staging release build attempted; result recorded
- [ ] Boundary lint rules proven to fire
- [ ] All 11 capabilities in §6 implemented, wired at startup, and covered by tests where testable
- [ ] Docs written; readiness table filled with real file paths and honest statuses
- [ ] Final message: what was built, what was verified (with commands), and what remains (gaps)
