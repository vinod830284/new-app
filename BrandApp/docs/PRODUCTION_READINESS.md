# Production readiness

Status of every mandatory production capability, with the evidence an auditor needs.
Legend: ✅ implemented, wired at startup and tested · ⚠️ partially implemented or not yet activated ·
❌ missing · N/A not applicable. Audit history: `docs/audit/` (independent runs of the senior audit prompt).

_Last verified: 2026-11-19 (Phase 9). `npm run validate` ✔ (typecheck; lint incl. architecture
boundaries and type-aware `no-floating-promises`; brand check; codemap check; 422/422 tests in 61
suites; coverage gates). `npm run format:check` ✔. iOS Debug simulator build ✔ (incl. the
`BrandPrivacyCover` local pod and `@callstack/liquid-glass`). Android `assembleStagingRelease` ✔ (`npm run android:release:local`).
Maestro `npm run e2e` ✔ 6/6 on the iOS simulator (iPhone 17 Pro, iOS 26.4)._

## Mandatory checklist

| Requirement | Status | Evidence | Severity if missing | Notes / recommendation |
|---|---|---|---|---|
| Crash reporting | ⚠️ code complete, **not activated** | `src/core/monitoring/crashReporter.ts` (init in `src/app/bootstrap.ts`; wraps the root only when initialised), `metro.config.js` (`withSentryConfig`), `android/app/build.gradle` (`sentry.gradle`), iOS Sentry build phases, `scripts/check-release-env.js` | Critical | JS + native crashes, hangs, release `<bundleId>@<version>+<build>`, dist, environment, redacted breadcrumbs. **Needs a Sentry project + DSN per environment in GitHub Environments**; the release gate refuses staging/prod builds without it. Then verify one test crash per environment. |
| Analytics | ⚠️ code complete, **not activated** | `src/core/analytics/analytics.ts`, `events.ts` (typed plan), `src/navigation/useNavigationTelemetry.ts`, consent toggle in Settings | Critical | **Needs PostHog keys per environment.** Open product/legal decision: consent default (currently on; India DPDP / GDPR favour opt-in). |
| Error boundaries | ✅ | `src/core/errors/ErrorBoundary.tsx`; root in `App.tsx`; every route and the tab container (`RootNavigator.tsx`) via `withScreenErrorBoundary` | Critical | Reports with boundary tag + component stack; retry resets the subtree. |
| Global error & promise handling | ✅ | `src/core/errors/globalErrorHandlers.ts`, Sentry rejection tracking, `src/core/query/queryClient.ts` (`classifyFailure`), `userMessage.ts`; lint `@typescript-eslint/no-floating-promises` (type-aware) | Critical | Session restore signs out only on `session_invalid`; other failures keep the session and offer a retry (`authService.test.ts`). |
| Backend force update | ✅ client | `src/core/appUpdate/*`, `src/core/remoteConfig/*`; contract + dummy response `config/app-config.json` (`docs/api/app-config.md`); tests | Critical | Store URL restricted to https App Store / Google Play. **Server endpoint to build** (backend plan). |
| Production logging | ✅ | `src/core/monitoring/logger.ts`, `redact.ts`; `no-console` lint | High | Console only in `__DEV__`; query-failure breadcrumbs carry only the key path (no search text/ids). |
| Environment management | ⚠️ | `.env.{development,qa,staging,production}`, `src/core/config/env.ts` (zod), `brand.config.json`, `scripts/check-release-env.js` (rejects missing values, http, debug keystore, **placeholder hosts in production**) | High | Android 4 flavors ✅. iOS: Debug (dev) + Release (prod) only; **QA/Staging iOS configurations still to add**. Production URLs are placeholders until the backend exists (the gate blocks them). |
| Remote configuration / feature control | ✅ | `config/app-config.json` → `remoteConfig.schema.ts` (theme, copy, tabs, listing, flags, kill switches, security switch); consumers: checkout, seller onboarding, sign-in methods, tabs | Medium | Hardened in Phase 8: protected copy namespaces, size caps, readable-contrast check, minimum tab permissions in code, prototype-safe overrides. **Sign + pin with the backend.** |
| Release & version tracking | ⚠️ | `package.json` version → Gradle; `-PversionCode` from CI; `.github/workflows/ci.yml` (PR: debug build; main/dispatch: release with injected secrets and an **always-on** release gate); `docs/RELEASE.md` | High | **No iOS CI yet** (macOS runner + signing). |

## Additional capabilities

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Encrypted local database | ✅ | `src/core/database/*` (op-sqlite + SQLCipher), key in `secureStorage.ts`; simulator proof (random header, "file is not a database") | Fails closed without SQLCipher; forward-only transactional migrations incl. FK-safe table rebuilds. |
| Fresh-install credential reset | ✅ | `src/core/storage/installGuard.ts` (+ test) | Also removes the sealed app-lock session. |
| Backup / device transfer exclusion | ✅ | `data_extraction_rules.xml`, `allowBackup=false` | |
| Runtime integrity (RASP) | ✅ | `src/core/security/*` (freeRASP 6), `SecurityGate.tsx`; checkout waits for the startup verdict | Release needs `RASP_*` (CI injects them). |
| App lock (biometric / passcode) | ✅ | `src/core/security/appLock/*`, `AppLockGate.tsx` | Session sealed in the lock item; **turning the lock off needs authentication** (Phase 8). |
| App-switcher privacy | ✅ | iOS `SceneDelegate.swift`; Android `MainActivity.kt` | |
| Screenshot / recording protection | ⚠️ | `useScreenCaptureProtection()` on sign-in, checkout, address form, order detail, seller order detail. Android: FLAG_SECURE. iOS: `ios/LocalPods/BrandPrivacyCover` covers the window while the screen is recorded/mirrored (module verified registered on the simulator) | **Physical-device verification pending** (simulators can't record like a device). |
| Accessibility | ✅ | `src/test/a11y.ts` + `src/navigation/accessibility.test.tsx` (every tappable element on 13 screens has a role and a name; scanner self-tested); `src/shared/theme/contrast.test.ts` (WCAG AA for both themes; config themes below AA are rejected); 44pt touch targets | VoiceOver/TalkBack walkthrough on devices pending. |
| Phone OTP auth | ✅ (local) | `src/features/auth/*`, `docs/api/auth.md` | Atomic rate limits, canonical numbers, no enumeration; SMS provider with the backend. |
| Money & orders | ✅ | `src/features/orders/*`, `docs/api/orders.md` | Integer paise, server-side pricing, idempotent + transactional placement, `price_changed` guard. |
| Seller isolation | ✅ | `src/features/seller/*`, `docs/api/seller.md` | Seller from the session; stock compare-and-set. |
| API contract | ✅ | `docs/api/openapi.yaml` (OpenAPI 3.1, Redocly lint clean), `src/test/openapiContract.test.js`, `docs/backend/SYNC_STRATEGY.md` | Every repository method mapped; conflicts and cutover defined. Backend to implement. |
| Repository contracts | ✅ | `model/*Repository.ts` per feature (client contracts, no user parameter); local adapters in `data/index.ts` bind the session user | Ready for OpenAPI and HTTP clients. |
| Secure token storage / refresh | ✅ | `secureStorage.ts`, `httpClient.ts` | |
| Deep linking | ⚠️ | `src/navigation/linking.ts` (+ id validation in `routes.tsx`) | Universal/App Links verification files pending; links opened while signed out are dropped. |
| Push notifications | ⚠️ | `src/navigation/notificationRouting.ts` (+ tests) | Provider (FCM/APNs) needs credentials. |
| Offline handling | ✅ | `networkStatus.ts`, `OfflineBanner.tsx` | |
| OTA updates | N/A | `docs/adr/0004-no-ota-updates.md` | |
| Certificate pinning | ❌ (backend phase) | — | Pin the API + config hosts when they exist. |
| E2E tests | ⚠️ | `e2e/maestro/*.yaml` (6 flows, pass locally on iOS) | Not yet in CI (needs a macOS/emulator job). |

## Dependency audit
`npm audit --omit=dev` advisories are in build-time glob tooling only (React Native CLI/Metro). CI fails
on critical runtime advisories. Native-only peers that look unused but are required:
`react-native-nitro-modules` + `react-native-quick-base64` (quick-crypto, MMKV),
`@react-native-async-storage/async-storage` (PostHog persistence).

## Known gaps — prioritised
| Priority | Gap | Owner / dependency |
|---|---|---|
| P0 | Sentry + PostHog projects and keys per environment; RASP values in GitHub Environments | User (accounts) |
| P1 | iOS QA/Staging configurations + iOS CI with signing | Apple developer account |
| P1 | Backend: app-config endpoint (signed), OTP SMS, server-side permissions, certificate pinning | Backend plan |
| P2 | Product photos to S3 + CDN (rows hold small data URIs until then) | Backend |
| P2 | Universal/App Links files; push provider; resume deep link after login | Domain, Firebase |
| P2 | Maestro in CI | CI runner |
| P3 | Physical-device checks: screenshot/recording protection, biometrics, RASP release behaviour, VoiceOver/TalkBack | Devices |
