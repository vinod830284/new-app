# Senior audit, run 1 (2026-11-19, before Phase 8 fixes)

Independent read-only run of `SENIOR_AUDIT_PROMPT.md`. Overall **8.0/10**. Fixes: `docs/phases/08-audit-polish.md`.

---

# React Native Engineering Audit: BrandApp

Scope: `/Users/vinodkumar/Desktop/application demo structure/BrandApp`. This was a read-only audit and I changed no files.

What I ran:
- `npx tsc --noEmit`: exit 0.
- `npx eslint . --ext .ts,.tsx,.js`: exit 0.
- `node node_modules/.bin/jest --silent --coverage`: 56 suites and 387 of 387 tests pass. Line coverage is 87.7% overall.
- `npx eslint --print-config` on one shared UI file, to check the effective rules.

I read the composition root, every `core/*` module, all of `auth`, the catalog, orders and seller data and hooks, the main screens, navigation, native configs, CI, the env files and the docs.

**Verified vs claimed.** "Verified" means I read it in the code or ran it. The following are claimed in the docs but cannot be checked from the repo, so I give them no credit either way:
- on-device SQLCipher proof
- freeRASP behaviour in release builds
- iOS privacy cover and biometric unlock
- the scrypt time on Hermes
- "Maestro 4/4" runs
- the Android `assembleStagingRelease` result

---

## 1. Executive Summary

**Overall Score: 8.0/10.** Architecture 8.5 · Maintainability 8.0 · Scalability 7.5 · Performance 7.5 · Security 8.0 · Testing 8.0

The engineering is unusually disciplined for this stage. The layers are enforced by ESLint. Data access sits behind repositories, and data is checked with zod at every boundary. Server state lives in TanStack Query. Errors are typed. Money is integer paise. The database is encrypted with SQLCipher and its key lives in Keychain or Keystore. There is RASP, app lock, force update, remote config and kill switches, and the tests are meaningful.

It is not yet 9+. The release pipeline is broken as written. Monitoring is coded but switched off in every environment. There is no iOS release path. A few reliability and UI-state bugs exist. The repository contracts are inconsistent, and one lint guard-rail has a hole.

Direct answers:
- **Production-ready?** No.
  - The backend does not exist, so release builds cannot sign anyone in: the OTP is only shown in `__DEV__` (`localAuthRepository.ts:87`).
  - CI cannot produce a launchable staging or production build (see C1).
  - Sentry and PostHog keys are empty in every `.env.*`.
  - For a pre-backend mobile codebase, it is in good shape.
- **Architecture scalable?** Mostly. It is feature-sliced with a public `index.ts` per feature and lint-enforced dependency direction, and remote config drives tabs, filters and copy. Two things weaken the "swap to NestJS in one line" claim:
  - Five repositories are typed from their implementation (`ReturnType<typeof create…>`), not from a contract.
  - Every repository method takes a client-side `User` object.
- **Easy to maintain?** Yes. `AGENTS.md`, `CODEMAP.md`, the phase records and the ADRs are excellent, and naming is consistent. `ProductEditorScreen` (455 lines, 10 `useState`) is the one god component.
- **Critical issues?** Two:
  - **C1**: the CI release pipeline.
  - **C2**: monitoring not activated in any environment.
- **Top 5 fixes:**
  1. Fix CI: inject `RASP_*`, always run the release gate, and stop building release AABs on PRs.
  2. Provision the Sentry and PostHog keys per environment and verify one crash plus one event per environment.
  3. Stop `restoreSession` from wiping the session on non-auth errors.
  4. Close the ESLint boundary hole for `src/shared/ui/**` and add type-aware `no-floating-promises`.
  5. Add an iOS CI and signing path, plus the iOS QA and Staging configurations.
- **Don't change:**
  - the layered architecture and its lint rules
  - the repository plus zod row validation
  - the `AppError` taxonomy with `classifyFailure`
  - the httpClient's single-flight refresh
  - the remote-config fallback chain with lenient arrays
  - pricing in integer paise
  - the transactional `placeOrder` with idempotency key
  - the per-user query keys
  - the encrypted DB with its narrow recovery
  - the installGuard
- **Debt to plan for:**
  - photos stored as data URIs in SQLite
  - the client-side "server" permission checks
  - the non-atomic token rotation
  - unsigned remote config with no certificate pinning
  - deep links dropped while signed out
  - no push provider
- **Serious problems if the app grows:**
  - Implementation-derived repository types will drift from the API contract.
  - Data-URI images will blow up memory.
  - The global `useRemoteConfig` section is the only shared config surface, which is fine for now.
- **Approve for a large production app?** The architecture, yes, conditionally. The release and ops pipeline, not yet.
- **Next cycle focus:** release pipeline and monitoring activation, the reliability fixes, a consistent repository contract (ready for OpenAPI), and an iOS build path.

## 2. Technology & Architecture Overview

**Stack**
- RN 0.88.1 with React 19.3.0 (`package.json`).
- New Architecture on: `newArchEnabled=true` in `android/gradle.properties`, `RCTNewArchEnabled` in `Info.plist`.
- Hermes on (`hermesEnabled=true`).
- TypeScript 6 in strict mode, with `noUncheckedIndexedAccess`, `noImplicitOverride` and `useUnknownInCatchVariables` (`tsconfig.json`).
- RN CLI, not Expo.

**Libraries**
- React Navigation 7: native-stack plus bottom-tabs.
- TanStack Query 5 for server state.
- Zustand 5 for client state (session, app lock, security, theme, preferences, privacy).
- MMKV 4 for non-sensitive key-value storage.
- `react-native-keychain` for secrets.
- op-sqlite with SQLCipher for the database.
- zod 4 for validation.
- i18next.
- Sentry RN 8 for crash reporting.
- PostHog RN for analytics.
- freeRASP 6 for runtime integrity.
- `react-native-config` for environments.
- `react-native-quick-crypto` (scrypt) and `@noble/hashes`.

**Startup flow**
- `index.js`: CSPRNG polyfill, then `bootstrap()` (crash reporter, global handlers, RASP, analytics, NetInfo, AppState focus, auth install and restore), then `require('./src/app/App')`.
- `App.tsx:39-62` nests: ErrorBoundary → SafeArea → QueryClientProvider → SecurityGate → AppUpdateGate → DatabaseGate → AppLockGate → PortalHost → RootNavigator.

**Navigation**
- Auth-gated screen sets (`RootNavigator.tsx:69-97`).
- Tabs come from remote config, filtered by server permissions (`AppTabs.tsx`, `visibleTabs.ts`).
- Route adapters in `routes.tsx` turn params into zod-validated props, so screens never touch navigation.

**Data**
- Repositories under `features/*/data` on an encrypted SQLite database.
- The HTTP client (`core/network/httpClient.ts`) exists, but only remote config uses it today.

**Environments**
- Four Android flavors.
- iOS has only Debug (dev) and Release (prod).
- `env.ts` validates the environment with zod.

**Not present**
- push provider
- certificate pinning
- iOS CI
- E2E in CI

## 3. 🚨 Critical Issues

**C1: The CI release pipeline cannot produce a launchable staging or production build.**
- Severity: Critical. Priority: P0.
- Location: `.github/workflows/ci.yml:47-90`, `src/core/config/env.ts:34-53`, `.env.staging`, `.env.production`.
- Problem:
  - The `android` job has no `if`, so it builds a signed staging release AAB on every `pull_request` and every push to `main`.
  - The release gate only runs for production or `workflow_dispatch` (`ci.yml:77-78`).
  - The inject step only sets `SENTRY_DSN` and `POSTHOG_API_KEY` (`:75-76`). `RASP_WATCHER_EMAIL`, `RASP_ANDROID_CERT_HASHES` and `RASP_IOS_TEAM_ID` are never injected and are empty in the committed files.
  - `env.ts` `superRefine` throws at module load for staging and production when they are missing.
  - Result: every automatic staging artifact crashes on launch, and every `workflow_dispatch` release fails the gate.
- Why it matters: there is no working path to a release build, and broken artifacts look green.
- Fix:
  - Inject `RASP_*` from GitHub Environment secrets in the same `sed` step.
  - Run `check-release-env.js` unconditionally before the Gradle build.
  - Gate the `android` job with `if: github.event_name != 'pull_request'`, or build a debug variant on PRs.

**C2: Crash reporting and analytics are not active in any environment.**
- Severity: Critical (mandatory production requirement). Priority: P0 before any beta.
- Location: every `.env.*` has `SENTRY_DSN=` and `POSTHOG_API_KEY=` empty; `crashReporter.ts:35-38`; `analytics.ts:83-88`.
- Problem: the code is complete and wired at startup, but nothing reports. The values depend on CI secrets that I cannot verify. iOS has no CI path at all, so iOS release builds never get a DSN injected (see H2).
- Fix: provision per-environment DSNs and keys as GitHub Environment secrets, add the iOS equivalent, and verify one test crash and one event per environment in the dashboards.

## 4. 🟠 High Priority Issues

**H1: Session restore signs the user out on any error, including transient storage errors.**
- Location: `src/features/auth/model/authService.ts:138-145`.
- Problem:
  - `catch (error) { …; await authService.signOut('session_expired') }` runs for every failure.
  - `resumeSession` opens the database (`getDatabase` → Keychain → SQLCipher). If that fails (Keychain or Keystore hiccup, disk full, DB busy), the stored session is deleted and the user is logged out.
  - With the planned network backend, the same code would log users out on a network error at launch.
- No test covers this (`authService.test.ts` only tests a revoked token).
- Fix: sign out only when `isAuthError(error) && error.code === 'session_invalid'`. Otherwise set `unauthenticated`, or better a retryable state, and keep the stored credentials. Add a test. Priority P0/P1.

**H2: No iOS release path.**
- Location: `.github/workflows/ci.yml` has no macOS job.
- iOS has only Debug and Release configurations; the docs acknowledge this in `docs/RELEASE.md` and `docs/PRODUCTION_READINESS.md`.
- Consequences: iOS crash reporting and source-map upload are never exercised, and there is no versioned iOS build pipeline (`sync-native-version.js` is manual). P1.

**H3: The ESLint architecture guard is weaker than documented.**
- Location: `.eslintrc.js:70-104`.
- Problem: the `screens/components/shared/ui` override (`:87`) redefines `no-restricted-imports`. ESLint overrides replace rule configuration rather than merging it, so `src/shared/ui/**` loses the "core/ and shared/ must not depend on features, navigation or app" pattern.
- Verified with `npx eslint --print-config src/shared/ui/Button.tsx`: only the feature-deep-import and data/network patterns remain.
- Also: `AGENTS.md` mandates "no floating promises (`runSafely`)", but nothing enforces it. Lint is not type-aware and `@typescript-eslint/no-floating-promises` is `undefined`.
- P1.

**H4: Repository contracts are inconsistent with the "mirrors the planned API" claim.**
- `catalog` and `auth` have explicit interfaces: `model/catalogRepository.ts`, `model/authRepository.ts`.
- Five repositories derive their types from the implementation:
  - `orders/data/orderRepository.ts:239`
  - `cartRepository.ts:156`
  - `addressRepository.ts:151`
  - `seller/data/sellerRepository.ts:390`
  - `wishlist/data/wishlistRepository.ts:76`
- Every method takes `user: User | null` from client state (for example `orderQueries.ts:117`), and the "security boundary" `assertCan` runs on that client-held object. An HTTP client would ignore it, because the server derives the user from the token.
- Impact: Phase 9 ("OpenAPI from repository interfaces") has no interface for most of the API surface.
- Fix: declare `XRepository` interfaces in `model/` for each feature, with user identity implicit, mirroring the HTTP contract. Inject the current user inside the local implementation via a `getCurrentUser` function instead of per-call parameters. P1.

**H5: Product photos are stored as base64 data URIs in SQLite and selected in list queries.**
- Location: `seller/model/photoPicker.ts:15-37` (each image up to `LIMITS.imageChars` = 700,000 characters, `productForm.ts:15`).
- The URIs are selected as `thumbnail_url` in the buyer list (`sqliteCatalogRepository.ts:85-90`, 20 rows per page) and in the seller list (`sellerRepository.ts:145`, `LIMIT 500`, unpaginated).
- Worst case is roughly 14 MB per catalog page or 350 MB for the seller list crossing JSI into JS strings and `<Image>` decoding. Data-URI strings are also used as React keys (`ProductDetailScreen.tsx:127,143`).
- The code comments acknowledge this as temporary until backend upload.
- Fix now: store images as files (app sandbox) and keep paths in the DB, or at minimum select a small thumbnail. Paginate the seller product list. P1 for the local phase.

## 5. 🟡 Medium Priority Issues

**M1: Missing error states that break the "every screen handles error with retry" rule.**
- `CheckoutScreen.tsx:73-84,104-106`:
  - If `cart` or `addresses` errors, the screen shows "no address" or a disabled button with no ErrorState or retry.
  - If `cart:use` is missing, the disabled query stays `isPending` forever, so the screen loads forever.
- `ProductEditorScreen.tsx:97-108`: when editing, an error or `null` (not found or not owned) renders an empty "edit" form.
- `ShopScreen.tsx:211-234`: next-page fetch errors are swallowed (`.catch(() => undefined)` and no footer error state), and there is no pull-to-refresh.

**M2: Deep links received while signed out are dropped.** No pending-link resume after login (`RootNavigator.tsx:69-75`); the docs acknowledge it.

**M3: Token rotation is not atomic with the Keychain write.**
- `resumeSession` revokes the old token and creates a new session (`localAuthRepository.ts:281-288`). `persist` then writes to the Keychain (`authService.ts:52-61`).
- If the process dies in between, the next launch replays a revoked token, which triggers "revoke ALL sessions" (`:269-275`) and logs the user out.
- The backend design needs the rotation grace window that the roadmap already notes.

**M4: Unvalidated row coercion contradicts the stated rule.**
- `AGENTS.md` says rows are zod-validated, but several reads use `String()` or `Number()`:
  - `sellerRepository.ts:34,86-91,124-131,149-155`
  - `orderRepository.ts:125,159-165`: `String(shipTo.full_name)` would store the text `"null"` for a null column.
- Seller revenue uses `money(Number(...))` with an implicit INR default (`sellerRepository.ts:131`).

**M5: Doc and code drift in `docs/PRODUCTION_READINESS.md`.**
- It says "216/216 tests"; there are 387.
- It cites the contract as `mock-server/app-config.json`; the real file is `config/app-config.json` (`mock-server/` only has `server.js`). `docs/DEVELOPER_GUIDE.md:334` has the same error.
- It says screenshot protection is "on Login" only; the hook is now on six screens.
- The P3 item "i18n not externalised" contradicts its own ✅ localisation row and the code.
- `threatPolicy.ts:5` says blocking is "production builds only", but `evaluateIntegrity` blocks in any non-`__DEV__` build, staging included.

**M6: Analytics consent defaults to on.**
- `privacyStore.ts:19` sets `analyticsEnabled: true`, and `bootstrap.ts:28` enables tracking before any choice. India's DPDP Act and GDPR markets expect affirmative consent; this is a product and legal decision.
- The store's persistence key is `StorageKeys.preferences` (`privacyStore.ts:26`) while regional preferences use `regionalPreferences`, which is confusing naming.

**M7: Force-update `storeUrl` accepts any URL scheme.** `remoteConfig.schema.ts:32` (`z.url()`) feeds `Linking.openURL` (`openStore.ts:9`). Restrict to `https:`, `itms-apps:` and `market:`. This is hardening, not an exploit, since the config server is trusted.

**M8: E2E tests are not in CI.** The six Maestro flows in `e2e/maestro/` are never run. `codemap:check` is in `npm run validate` but not in CI.

**M9: `ProductEditorScreen` is a god component.**
- 455 lines, 10 `useState`, a hard-coded default `categoryId` of `'cat_kurtas'` (`:69`), and no unsaved-changes guard.
- Use a `useReducer` or form-state hook in `model/` and take the default from the categories list.

## 6. 🔵 Low Priority / Nice-to-Have Improvements

- **Type escapes**:
  - `routes.tsx:257-271`: seven `as ComponentType<TabProps<TabId>>` casts.
  - `AppTabs.tsx:63`: `t(tab.labelKey as never)`.
  - `AppTabs.tsx:67`: `...({ iconName: tab.icon } as object)` smuggles a custom option past the types.
  - `user.seller!` in `sellerRepository.ts:28,97`.
  - `id!` in `sellerQueries.ts:44`.
- `LoginScreen.tsx:69-76`: the `useEffect` has no dependency array, so it re-subscribes `BackHandler` on every render. Use a ref for `goBack`.
- `SplashOverlay.tsx:51-71`: floating `.then` chain.
- `queryClient.ts:50`: logs `JSON.stringify(queryKey)` into breadcrumbs. Catalog keys contain the user's search text.
- `analytics.screen` (`analytics.ts:109-114`): no try/catch, unlike `track`.
- `sellerQueries.ts:120`: hard-coded `['orders']` key instead of `orderKeys.all`.
- `Info.plist` sets `NSAllowsLocalNetworking=true` in release too.
- `index.js:9-17`: the comment says bootstrap runs before any application module, but `bootstrap.ts` statically imports `@/features/auth` and `@/features/settings`. This only holds because Metro's default `inlineRequires` makes those imports lazy, and the side-effect `import '@/core/i18n/i18n'` still runs before `crashReporter.init()`.
- `CheckoutScreen.tsx:150`: computes the line total in the UI (`unitPrice.amountMinor * quantity`) instead of using `lineTotalMinor` from `pricing.ts`.

## 7. Architecture Review

**Good (verified)**
- Dependency direction app → navigation → features → core/shared is enforced by `no-restricted-imports` (`.eslintrc.js`), apart from the H3 hole.
- Features expose `index.ts` public APIs.
- Cross-feature composition goes through render props from navigation, for example `renderProductAccessory` and `renderPurchaseBar` in `routes.tsx:53-101`, so catalog does not depend on wishlist or orders.
- Dependency inversion for auth: `configureHttpAuth` (`httpClient.ts:62`) keeps core free of feature imports.
- Domain logic lives in pure, tested modules: `pricing.ts`, `shopFilters.ts`, `productForm.ts`, `lockPolicy.ts`, `evaluateUpdate.ts`, `threatPolicy.ts`.

**Problems**
- H4: inconsistent repository contracts, and the user is passed explicitly.
  - Why it matters: the swap to an API is not a one-line change, and the security story ("repository is the boundary") only holds in the local stand-in.
  - Recommended shape: `interface OrderRepository { placeOrder(input): Promise<Order>; … }` in `model/`. The local implementation gets `getUser: () => User | null` at construction.
- `orders`, `seller` and `wishlist` import `User` and `assertCan` from `@/features/auth` inside their data layer. This is acceptable, but it couples every data module to auth's model; a small `core/session` contract type would decouple them.

## 8. Maintainability Review

- Naming and file organisation are consistent.
- Comments explain why, not what, which is excellent.
- `CODEMAP.md` is generated and checked by `codemap:check`.
- The largest files are reasonable (`sellerRepository` 390, `localAuthRepository` 337 lines), except `ProductEditorScreen` (M9).
- Magic values are mostly in tokens, `LIMITS` and config; `'cat_kurtas'` is the exception.
- Dead code: `@react-native-async-storage/async-storage`, `react-native-quick-base64` and `react-native-nitro-modules` are not imported in `src/`. They are legitimate peers of PostHog (optional) and of quick-crypto/MMKV (required), but nothing documents that.
- Drift between docs and code: M5.

## 9. Scalability Review

At 2x features, 5x developers and multiple services:
- Lint-enforced layers, per-feature key factories and a `clients.ts` per service (`core/network/clients.ts`) scale well.
- Remote-config-driven tabs, filters and copy reduce release pressure.

Bottlenecks:
- **Fix now**: implementation-typed repositories (H4), data-URI images (H5), no iOS CI (H2).
- **Acceptable at current scale**: a single `useRemoteConfig` query for all config sections, `Routes` and `TAB_SCREENS` as one central file, and `routes.tsx` growing with every screen.
- Onboarding is strong: `AGENTS.md`, `DEVELOPER_GUIDE.md`, the phase records and the ADRs.

## 10. React & React Native Review

**Good**
- Effects clean up listeners and timers: `useAppLockLifecycle.ts:48-51`, `screenProtection.ts:52-54`, `SplashOverlay.tsx:75-79`.
- Error boundaries are wrapped at module scope, not in render (`routes.tsx:244-271`).
- Selectors are narrow (`sessionStore.ts:38-41`).
- Optimistic updates roll back (`wishlistQueries.ts:43-59`).
- `useSyncExternalStore` is used for online status.
- Animations use the native driver and respect reduce motion.

**Issues**
- M1 error states.
- `LoginScreen` effect without a dependency array.
- `ShopScreen.tsx:84`: an `eslint-disable` on `exhaustive-deps` is used to track analytics on filter change. It works, but the analytics would be simpler as a callback from the filter actions.
- `AppTabs.tsx:53`: keying the Navigator on the tab ids deliberately remounts the tabs on role switch. That is acceptable and documented.

## 11. TypeScript Review

- Strict mode plus `noUncheckedIndexedAccess`.
- No `any`; the lint rule is `error` and the code is clean.
- zod at every untrusted boundary: env, brand, remote config, storage reads, DB rows (mostly), route params, push payloads.
- Typed i18n keys, typed analytics event map, discriminated unions for update decisions and login steps.
- Weak spots:
  - about 12 non-null assertions
  - the navigation casts listed in section 6
  - `String()`/`Number()` coercions on untyped `SqlRow` (M4)
- Overall, TypeScript provides real compile-time safety. Where it "behaves like JS" is the DB row coercion in seller and order code and `AppTabs` options smuggling.

## 12. State Management Review

- **Server state**: TanStack Query only, with per-user keys (`orderKeys`, `sellerKeys`, `wishlistKeys`) and `queryClient.clear()` on sign-out (`authService.ts:100`).
- **Client state**: small Zustand stores (session, app lock, security, theme, preferences, privacy). Tokens are deliberately kept out of stores (`sessionStore.ts:6-9`).
- **Persistence**: MMKV for non-sensitive data, with zod-validated hydration. Keychain for secrets.
- No god store and no server data duplicated into stores.
- Remaining issue: the module-level mutable `tokens` in `authService.ts:48` is intentional, but it means `signOut`, `restoreSession` and the lock flows share hidden state. It is tested, so fine.

## 13. API & Data Layer Review

**httpClient**
- Timeouts and caller cancellation merged into one `AbortController` (`:103-113`).
- Single-flight 401 refresh, tested with three concurrent requests.
- Typed `AppError` mapping and zod contract validation that logs the shape, never the payload.
- Retries live in Query: `shouldRetry` covers network, timeout and 5xx only, with exponential backoff.
- No request deduplication beyond Query's, which is fine.

**Remote config**: network → last-known-good cache → bundled defaults, with section-level `.catch` and lenient arrays. Very robust.

**Pagination**: keyset with sort-bound cursors in the catalog. The seller list uses `LIMIT 500` with no pagination.

**Offline**: NetInfo is bridged to `onlineManager`, plus a global banner. Screens rely on the banner and have no per-screen offline UI.

**Placeholders**: `.env.production` has `API_BASE_URL=https://dummyjson.com` and `CONFIG_API_URL=https://config.example.com`. The release gate only checks for https, so it would pass these placeholders.

**Separation from UI**: enforced by lint for screens and components, which cannot import `data/` or the network.

## 14. Performance Review

- 🟠 **H5**: data-URI images in DB rows and list queries (memory, JS heap, Image decode).
- 🟡 Plain RN `Image` with remote catalog images (`picsum.photos`, `catalogSeed.ts:187`) and no disk cache or prefetch control. Consider a caching image component once real CDN images arrive.
- 🟡 The seller product list is unpaginated (`LIMIT 500`).
- 🔵 Data-URI strings used as React keys (`ProductDetailScreen.tsx:127,143`).
- 🔵 On a first launch with no cache, `AppUpdateGate` waits up to 5 s for config. This is bounded and intended.
- **Good**:
  - FlatList everywhere lists are unbounded.
  - `getItemLayout` for the row layout.
  - `React.memo` on `ProductCard`.
  - Debounced search.
  - scrypt runs natively off the JS thread (`core/crypto/scrypt.ts`).
  - Native-driver animations.
- I did not see unnecessary memoization.

## 15. Security Review

**Actual vulnerabilities**: none confirmed in the mobile code for its current phase.

**Potential risks**
- Local auth is not account security. The device verifies OTPs and the client-side `assertCan` is the "boundary". The roadmap acknowledges this (`ROADMAP.md`, "Important constraint").
- Remote config is unsigned and there is no certificate pinning. A MITM on the config host could flip `killSwitches`, `blockCompromisedDevices` or `storeUrl` (M7). The docs acknowledge this as hardening.
- H1 is a reliability problem with a security flavour: logouts caused by storage hiccups.
- Analytics consent defaults to on (M6).
- Search text can reach crash breadcrumbs through query keys.

**Strong controls (verified)**
- SQLCipher with fail-closed checks: refuses a non-SQLCipher build or a malformed key (`opSqliteDriver.ts:45-54`).
- Key stored with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`.
- installGuard against Keychain resurrection after reinstall.
- OTP from a CSPRNG with rejection sampling, hashed with scrypt and compared in constant time.
- Refresh-token rotation with replay revocation.
- Redaction in logs, breadcrumbs and `beforeSend`.
- `allowBackup=false` and data-extraction exclusions.
- Cleartext only in debug: the `${usesCleartextTraffic}` placeholder is set by the RN Gradle plugin, which I infer rather than saw.
- Deep-link origin allow-list and id validation.
- Push payload allow-list.
- RASP threat policy with a remote off-switch.
- App lock seals the session behind biometrics.
- FLAG_SECURE on sensitive screens.

**Dependency vulnerabilities**: CI only fails on critical advisories (`ci.yml:45`). Consider `--audit-level=high` for runtime dependencies.

## 16. Error Handling & Reliability

- **Root plus per-screen boundaries**: reported with a `boundary` tag and component stack, recoverable reset (`ErrorBoundary.tsx`).
- **Global handlers**: chained `ErrorUtils` (`globalErrorHandlers.ts:18-35`), Sentry's rejection tracking, and Query/Mutation cache `onError` with `classifyFailure`, so there are no duplicate or false reports.
- **User-facing messages** are mapped by error kind (`userMessage.ts`) and never show raw errors.
- **DB open failures**: ErrorState with retry (`DatabaseGate.tsx`).
- **Gaps**:
  - H1 (restore).
  - M1 (checkout, editor, pagination error states).
  - The `AppTabs` "App" screen and `AppTabBar` have no screen-level boundary, so a crash there falls to the root boundary and remounts everything.
  - Native module failure handling exists for RASP and screen protection, but not explicitly for MMKV or Keychain throwing at import or first use.

## 17. Testing Review

387 tests in 56 suites, all passing. They run real migrations and repository SQL through sql.js (`src/test/sqlJsDatabase.ts`). Flow tests cover purchase, seller and navigation. There are a11y tests and a contrast test. Coverage gates are per critical layer (`jest.config.js`), with 95% on orders data and model.

**Well protected**
- pricing
- order placement (idempotency, stock races)
- OTP rules
- session rotation and replay
- permissions
- httpClient refresh
- remote-config fallback
- force-update decisions
- lock policy

**Unprotected or weak (from coverage)**
- `bootstrap.ts` 0%
- `App.tsx` 0%
- `localData.ts` 11%
- `analytics.ts` 36%
- `globalErrorHandlers.ts` 27%
- `crashReporter.ts` 49%
- `networkStatus.ts` 0%
- `OfflineBanner` 0%
- `AppConfigEffects` 0%
- `Portal.tsx` 41%
- `opSqliteDriver.ts` 29% (native, expected)

**Missing scenarios**
- restore with a transient DB failure (H1)
- checkout with cart or address query errors
- pagination failure
- editing a non-owned product id

E2E: six Maestro flows exist but are not in CI.

## 18. Dependency Review

- Versions are current for RN 0.88. No duplicate libraries solving the same problem.
- The `@noble/hashes` and `quick-crypto` split is justified: SHA-256 and random bytes in JS, scrypt native.
- `react-native-image-picker` is pinned to `8.3.0` and `quick-crypto` to `1.1.10`. Pinning exact versions for native crypto is fine.
- **Risks**:
  - freeRASP is a closed-source native SDK that sends telemetry to Talsec. It is documented but is a vendor dependency.
  - `react-native-config` needs native rebuilds for env changes.
  - The optional and peer dependencies (async-storage, quick-base64, nitro-modules) need a comment so nobody removes them as unused.
- Dependabot is configured (`.github/dependabot.yml`).

## 19. Code Smells & Technical Debt

- **God component**: `ProductEditorScreen`.
- **Hidden coupling**: the `['orders']` literal key in `sellerQueries.ts:120`.
- **Implementation-typed contracts**: H4.
- **Data URIs**: H5.
- **Coercion** instead of validation: M4.
- **Type smuggling** in `AppTabs`.
- No circular dependencies observed: lint forbids feature-internal cross-imports.
- No premature abstraction or over-engineering of note. The config-driven UI is justified by the stated product goal.

## 20. What's Already Good (preserve)

1. Lint-enforced architecture with a feature public API, and route adapters that keep screens navigation-agnostic and easy to test.
2. Typed `AppError` plus `classifyFailure`. This gives exactly one report per real bug and no noise from expected failures.
3. zod at every trust boundary, including persisted MMKV data and remote config, with forward-compatible lenient arrays.
4. Money as integer paise with `assertMinor` guards, and `placeOrder` as one transaction with an idempotency key and conditional stock decrements.
5. The encrypted DB with narrow, documented recovery, transactional forward-only migrations and a downgrade refusal.
6. The force-update chain (network → cache → defaults, fail-open, re-evaluated on foreground) and kill switches with consumers (checkout, seller onboarding).
7. Per-user query keys and a cache wipe on sign-out.
8. Excellent documentation for humans and AI (`AGENTS.md`, `CODEMAP.md`, phase records, ADRs).

## 21. Rating Dashboard

| Category | Score |
|---|---|
| Architecture | 8.5/10 |
| Maintainability | 8.0/10 |
| Scalability | 7.5/10 |
| React/React Native Practices | 8.0/10 |
| TypeScript | 8.5/10 |
| State Management | 8.5/10 |
| Performance | 7.5/10 |
| Security | 8.0/10 |
| Reliability | 7.5/10 |
| Testing | 8.0/10 |
| Dependencies | 8.0/10 |
| Code Quality | 8.5/10 |
| **Overall** | **8.0/10** (mean 8.04) |

Why these scores:
- **Architecture and TypeScript** are near 9; H4 and H3 hold them back.
- **Reliability** is held back by H1 and M1.
- **Performance** is held back by H5.
- **Scalability** is held back by H2, H4 and H5.
- **Testing** is strong on business logic; startup, monitoring and E2E in CI are untested.
- **The 9/10 bar is withheld** because two mandatory requirements (crash reporting and analytics) are not active anywhere and the release pipeline is broken (C1, C2).

## 22. Top 5 Recommendations

1. Fix CI (C1): inject `RASP_*`, run the gate always, and make the PR build a debug variant.
2. Activate and verify Sentry and PostHog per environment, and add an iOS CI and signing path (C2, H2).
3. Make `restoreSession` sign out only on `session_invalid`, with a test (H1).
4. Close the lint hole and add type-aware `no-floating-promises` (H3).
5. Define interface contracts for the orders, cart, address, seller and wishlist repositories, with implicit user, ready for OpenAPI. Move photos out of DB rows (H4, H5).

## 23. Refactoring Roadmap

**P0: fix immediately**

| Problem | Solution | Complexity | Expected benefit |
|---|---|---|---|
| C1: CI release pipeline | Inject `RASP_*` and gate every release build | Low | A working, trustworthy release pipeline |
| C2: monitoring inactive | Provision DSNs and keys, verify in dashboards | Low | The mandatory requirement is actually met |
| H1: restore wipes sessions | Narrow the `catch` | Low | No spurious logouts |

**P1: fix soon**

| Problem | Solution | Complexity | Expected benefit |
|---|---|---|---|
| H2: no iOS release path | iOS CI with fastlane match or Xcode Cloud, plus QA and Staging configs | Medium | Parity with Android |
| H3: lint guard-rail gaps | Type-aware lint, fixed overrides | Low–Medium | Rules enforced, not just documented |
| H4: repository contracts | Interfaces for five repositories | Medium | A real backend swap |
| H5: images in DB rows | File storage plus pagination | Medium | Bounded memory |
| M1: missing error states | Add error states with retry | Low | Meets the stated screen contract |

**P2: improve**

| Problem | Solution | Complexity |
|---|---|---|
| M3: rotation atomicity | Grace window in the backend design | Medium |
| M4: unvalidated rows | zod schemas for seller and order rows | Low |
| M5: doc drift | Refresh the docs | Low |
| M6: consent default | Make it a product decision | Low |
| M8: E2E not in CI | Maestro in an emulator CI job | Medium |
| M9: editor size | Reducer or form hook | Medium |

**P3: nice to have**
- Low-priority list in section 6
- Image caching component
- Certificate pinning and signed remote config, once the backend exists

## 24. Developer Experience Score

**Developer Experience Score: 8.5/10.**
- Strong: `npm run validate`, `codemap`, `brand:apply`, `env:check`, documented read order, a phase-by-phase decision log, colocated tests, and a test DB that runs real SQL.
- Held back by:
  - iOS environments not set up
  - stale readiness doc details (M5)
  - native-module peer dependencies that look unused
  - no local or CI way to run E2E automatically

## 25. Final Verdict

This is a well-architected codebase at about 8/10. The layering, validation, error taxonomy, money handling and security posture are already at production level, and the tests protect the business-critical paths.

The ceiling right now is operational. The release pipeline is broken (C1). Crash reporting and analytics are coded but not active anywhere (C2). iOS has no release path (H2).

A handful of concrete defects also block a 9:
- spurious logout on transient failures (H1)
- screens without error states (M1)
- data-URI images in list queries (H5)
- an architecture lint rule that does not apply where it claims to (H3)
- repository types derived from implementations rather than contracts (H4)

None of these needs a rewrite. All are bounded P0/P1 changes. With C1, C2 and H1–H5 fixed and verified, the codebase would credibly score 9+ for its stage.

Production use on real accounts still depends on the NestJS backend taking over authentication, permissions, OTP delivery, config signing and certificate pinning, as the roadmap already plans.

### Mandatory Production Readiness Checklist

| Requirement | Status | Evidence | Severity | Recommendation |
|---|---|---|---|---|
| Crash Reporting | ⚠️ Code complete; not active in any env | `crashReporter.ts:34-73` (init in `bootstrap.ts:25`, release/dist/env, native crashes, hangs, redaction); `metro.config.js` `withSentryConfig`; `sentry.gradle`; `SENTRY_DSN=` empty in all `.env.*` | Critical | Provision DSNs, iOS CI upload, verify a test crash per env |
| Analytics | ⚠️ Code complete; not active | `analytics.ts`, typed `events.ts`, central screen tracking `useNavigationTelemetry.ts`; `POSTHOG_API_KEY=` empty; consent default on (`privacyStore.ts:19`) | Critical | Provision keys; decide consent default |
| Error Boundaries | ✅ | Root `App.tsx:39`; per screen `routes.tsx:244-271`; reports to crash reporter `ErrorBoundary.tsx:40-45`; tested | — | Add a boundary around `AppTabs`/tab bar |
| Global Error Handling | ✅ (one defect) | `globalErrorHandlers.ts`, `queryClient.ts:34-67`, `userMessage.ts`; H1 in `authService.ts:138-145` | High (H1) | Narrow the restore `catch`; type-aware no-floating-promises |
| Backend Force Update | ✅ client side | `AppUpdateGate.tsx`, `evaluateUpdate.ts`, `version.ts`, `remoteConfigService.ts` (cache, offline), per-platform rules in `remoteConfig.schema.ts:29-33,114-118`; backend endpoint not built (mock only) | Critical until backend ships | Build the endpoint; restrict `storeUrl` schemes |
| Production Logging | ✅ | `logger.ts` (console only `__DEV__`, `LOG_LEVEL`, breadcrumbs), `redact.ts`; `no-console` lint | Low | Drop search text from query-key breadcrumbs |
| Environment Management | ⚠️ | 4 Android flavors (`build.gradle:12-21,150-181`); `env.ts` zod; iOS only Debug/Release; placeholder prod URLs; CI injection incomplete | High | iOS QA/Staging configs; fix CI injection; reject placeholder hosts in the gate |
| Remote Configuration | ✅ | `remoteConfig.schema.ts` (flags, kill switches, security switch), consumers `CheckoutScreen.tsx:58`, `SellerAccountCard.tsx:29`, `SignInMethods.tsx:17-18` | Medium | Sign the config, enforce kill switches server-side |
| Release Tracking | ⚠️ | `appInfo.release` `<bundleId>@<version>+<build>`; `versionCode` from CI; `sync-native-version.js` manual; CI Android only and broken (C1) | High | Fix C1; add iOS CI with build numbers |

---

## Appendix: Fixable now

| # | Location | Severity | Issue | Smallest fix |
|---|---|---|---|---|
| 1 | `.github/workflows/ci.yml:47,73-78` | Critical | Release AABs are built on every PR/push without the gate; `RASP_*` is never injected, so artifacts crash at launch and dispatches fail the gate | Add `sed` lines for `RASP_WATCHER_EMAIL`, `RASP_ANDROID_CERT_HASHES`, `RASP_IOS_TEAM_ID` from secrets; remove the `if:` on the gate step; add `if: github.event_name != 'pull_request'` to the `android` job |
| 2 | `src/features/auth/model/authService.ts:138-145` | High | Any restore error (DB or Keychain) deletes the session | `if (isAuthError(error) && error.code === 'session_invalid') await authService.signOut('session_expired'); else useSessionStore.getState().setUnauthenticated();`, keep credentials, and add a test |
| 3 | `.eslintrc.js:87-104` | High | The `shared/ui` override drops the "no features/navigation/app" pattern | Add `{ group: ['@/features/*','@/features/**','@/navigation/*','@/app/*'] }` to that override's patterns, or move `src/shared/ui/**` into its own override with both pattern sets |
| 4 | `.eslintrc.js` (parserOptions) | Medium | `no-floating-promises` is mandated but not enforced | Add `parserOptions.project: './tsconfig.json'` and `'@typescript-eslint/no-floating-promises': 'error'` for `src/**/*.ts(x)` |
| 5 | `src/features/orders/screens/CheckoutScreen.tsx:73-84` | Medium | No error state or retry for cart or address failures | After the pending check, `if (cart.isError \|\| addresses.isError) return <ErrorState … onRetry={() => { cart.refetch(); addresses.refetch(); }} />` |
| 6 | `src/features/seller/screens/ProductEditorScreen.tsx:97-108` | Medium | Editing an errored or missing product shows a blank form | Add branches for `existing.isError` (ErrorState with retry) and `productId && existing.data === null` (EmptyState "not found") |
| 7 | `src/features/catalog/screens/ShopScreen.tsx:211-234` | Medium | Next-page errors are swallowed | `ListFooterComponent`: when `list.isFetchNextPageError`, render ErrorState with retry `fetchNextPage` |
| 8 | `src/features/orders/data/orderRepository.ts:127-165` | Medium | Address row coerced with `String()`; null becomes the text `"null"` | Parse with a zod `addressRow` schema before the insert |
| 9 | `src/features/seller/data/sellerRepository.ts:84-91,149-155` | Medium | Unvalidated `String()`/`Number()` row mapping | zod row schemas, matching the catalog repository |
| 10 | `src/features/seller/data/sellerRepository.ts:145` | Medium | Unpaginated `LIMIT 500` selecting data-URI thumbnails | Lower the limit or paginate; select thumbnails lazily |
| 11 | `src/core/remoteConfig/remoteConfig.schema.ts:32` | Medium | `storeUrl` accepts any URL scheme | `z.url().refine(u => /^(https\|itms-apps\|market):/.test(u))` |
| 12 | `docs/PRODUCTION_READINESS.md:5,16,40,58,62` and `docs/DEVELOPER_GUIDE.md:334` | Medium | Stale test count; wrong `mock-server/app-config.json` path; stale screenshot-protection and i18n rows | Update to 387 tests and `config/app-config.json`; list the six protected screens; remove the P3 i18n item |
| 13 | `src/features/settings/model/privacyStore.ts:19` | Medium (product) | Analytics consent defaults to on | Default to `false` or show a first-launch consent prompt, per product and legal decision |
| 14 | `src/features/seller/screens/ProductEditorScreen.tsx:69` | Low | Hard-coded `'cat_kurtas'` | Initialise from `categories.data?.[0]?.id` |
| 15 | `src/features/seller/hooks/sellerQueries.ts:120` | Low | Literal `['orders']` key | Export `orderKeys` from `@/features/orders` and use `orderKeys.all` |
| 16 | `src/features/auth/screens/LoginScreen.tsx:69-76` | Low | Effect without a dependency array re-subscribes `BackHandler` every render | Keep `goBack` in a ref and use deps `[step.name]` |
| 17 | `src/core/query/queryClient.ts:50` | Low | Query keys, including search text, go into breadcrumbs | Log `key[0..1]` only, or redact the `search` field |
| 18 | `src/core/analytics/analytics.ts:109-114` | Low | `screen()` is not try/catch-guarded, unlike `track()` | Wrap it the same way as `track` |
| 19 | `src/app/SplashOverlay.tsx:51-71` | Low | Floating `.then` chain | Append `.catch(() => undefined)`, or wrap the promise in `runSafely` |
| 20 | `.github/workflows/ci.yml:30-45` | Low | `codemap:check` and Maestro are not run in CI; audit level is critical only | Add `npm run codemap:check`; consider `--audit-level=high` |

I wrote no files apart from scratch output in the session scratchpad, which held the tsc, eslint and jest logs.

