# Production readiness

Status of every mandatory production capability, with the evidence an auditor needs.
Legend: ✅ implemented, wired at startup and tested · ⚠️ partially implemented · ❌ missing · N/A not applicable.

_Last verified: 2026-11-18. `npm run validate` → typecheck ✔, lint ✔ (incl. architecture boundary rules),
86/86 tests ✔, coverage gates ✔. `npm run format:check` ✔. Production JS bundle (`npm run bundle:check`) ✔. Android `SENTRY_DISABLE_AUTO_UPLOAD=true ./gradlew assembleStagingRelease` → **BUILD SUCCESSFUL** (R8 + resource shrinking on, `.env.staging` selected). iOS `pod install` ✔ (ENVFILE mapping applied); iOS `xcodebuild` Debug simulator build → **BUILD SUCCEEDED**._

## Mandatory checklist

| Requirement | Status | Evidence | Severity if missing | Notes / recommendation |
|---|---|---|---|---|
| Crash reporting | ✅ | `src/core/monitoring/crashReporter.ts` (init in `src/app/bootstrap.ts` before anything else), `metro.config.js` (`withSentryConfig`), `android/app/build.gradle` (`sentry.gradle`), iOS build phases "Bundle React Native code and images" (sentry-xcode.sh) + "Upload Debug Symbols to Sentry" | Critical | JS + native iOS/Android crashes, app hangs, release `<bundleId>@<version>+<build>`, `dist`, environment, redacted breadcrumbs, opaque user id. Release builds blocked without DSN (`scripts/check-release-env.js`). |
| Analytics | ✅ | `src/core/analytics/analytics.ts`, `events.ts` (typed tracking plan), `src/navigation/useNavigationTelemetry.ts` (central screen tracking), consent toggle in `src/features/settings` | Critical | Lifecycle events from SDK, `environment`/`release` super-properties, per-environment project keys, no PII, opt-out persisted. |
| Error boundaries | ✅ | `src/core/errors/ErrorBoundary.tsx`; root in `src/app/App.tsx`; per-screen via `withScreenErrorBoundary` in `src/navigation/routes.tsx`; test `ErrorBoundary.test.tsx` | Critical | Reports with `boundary` tag + component stack; retry resets the subtree. |
| Global error & promise handling | ✅ | `src/core/errors/globalErrorHandlers.ts` (ErrorUtils chain + `runSafely`), Sentry ReactNativeErrorHandlers (unhandled rejections), `src/core/query/queryClient.ts` (QueryCache/MutationCache `onError`), `src/core/errors/userMessage.ts` | Critical | Typed `AppError` kinds drive retry and user copy; raw errors never shown to users. |
| Backend force update | ✅ | `src/core/appUpdate/*` (`evaluateUpdate`, `AppUpdateGate`, `ForceUpdateScreen`, `SoftUpdateBanner`), `src/core/remoteConfig/*`, contract in `mock-server/app-config.json`; tests `AppUpdateGate.test.tsx`, `evaluateUpdate.test.ts`, `version.test.ts` | Critical | Per-platform min/latest/store URL, SemVer compare, soft + hard update, last-known-good cache enforces offline, re-check on foreground, 5s timeout, fail-open defaults. **The real backend endpoint must be implemented server-side** (mock provided). |
| Production logging | ✅ | `src/core/monitoring/logger.ts`, `redact.ts` (+ tests); ESLint `no-console` | High | Console only in `__DEV__`, `LOG_LEVEL` per env, warn/error → breadcrumbs, error → crash report, recursive redaction of tokens/passwords/JWTs. |
| Environment management | ⚠️ | `.env.{development,qa,staging,production}`, `.env.example`, `src/core/config/env.ts` (zod), Android flavors in `android/app/build.gradle`, `ios/Podfile` ENVFILE mapping, `scripts/check-release-env.js` | High | Android: 4 installable flavors with own app ids, names and deep-link hosts ✅. iOS: Debug → development, Release → production; **QA/Staging build configurations + per-env bundle ids still need to be created in Xcode** (mapping already in Podfile). |
| Remote configuration / feature control | ✅ | `src/core/remoteConfig/remoteConfig.schema.ts` (`features`, `killSwitches`), `useFeatureFlag` (product search), `useKillSwitch` (product detail); tests in `ProductListScreen.test.tsx`, `ProductDetailScreen.test.tsx` | Medium | Percentage rollouts/targeting are a backend concern; PostHog feature flags can be adopted later behind the same hooks. |
| Release & version tracking | ⚠️ | `package.json` version → Gradle `versionName`; `-PversionCode` from CI; `scripts/sync-native-version.js` (iOS); `.github/workflows/ci.yml`; `docs/RELEASE.md` | High | Android CI produces signed, Sentry-symbolicated builds; prod builds blocked without the upload key. **No iOS CI job yet** (needs a macOS runner + signing via fastlane match or Xcode Cloud). |

## Additional capabilities

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Secure token storage | ✅ | `src/core/storage/secureStorage.ts` | Keychain/Keystore, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, zod-validated on read; tokens never in state, logs or analytics (asserted in `authService.test.ts`). |
| Token refresh | ✅ | `src/core/network/httpClient.ts` | Single-flight refresh; covered by a 3-concurrent-401 test. |
| Deep linking | ⚠️ | `src/navigation/linking.ts` (allow-list `filter`), route param validation in `routes.tsx`, Android intent filters, iOS `CFBundleURLTypes` | Custom scheme ✅, Android App Links filter ✅. **iOS Universal Links need the Associated Domains entitlement + `apple-app-site-association`; Android needs `assetlinks.json` on the host.** Links opened while signed out are dropped (no "resume after login"). |
| Push notifications | ⚠️ | `src/navigation/notificationRouting.ts` (+ tests) | Payload validation + routing done. **Provider (FCM/APNs) not installed** because it requires project credentials. Wire `@react-native-firebase/messaging` (or Notifee) to `handleNotificationOpened`. |
| Offline handling | ✅ | `src/core/network/networkStatus.ts`, `src/app/OfflineBanner.tsx` | Queries pause offline and refetch on reconnect; session survives offline restarts. |
| OTA updates | N/A | `docs/adr/0004-no-ota-updates.md` | Deliberate decision; force update + kill switches cover emergencies. |
| Accessibility | ✅ | `src/shared/ui/*` | Roles, labels, states, live regions, font-scale cap. Not yet audited with VoiceOver/TalkBack on devices. |
| Android hardening | ✅ | `AndroidManifest.xml` (`allowBackup=false`, cleartext only in debug), R8 + resource shrinking in release | |
| Certificate pinning | ❌ (hardening) | — | Not implemented. Recommended for high-risk domains (payments/health) via `react-native-ssl-public-key-pinning`, with a pin-rotation plan. Not a vulnerability by itself. |
| E2E tests | ⚠️ | `e2e/maestro/*.yaml` | Flows written for the critical path; not yet run in CI (needs an emulator job). |

## Dependency audit
`npm audit --omit=dev` reports advisories only in **build-time glob/path-matching packages**
(`glob`, `minimatch`, `picomatch`) pulled in transitively by the React Native CLI/Metro toolchain.
They are not part of the shipped JS bundle. `npm audit fix --force` would downgrade/break the
toolchain, so they are tracked through Dependabot (grouped React Native upgrades) instead.
CI fails on **critical** runtime advisories.

## Known gaps — prioritised
| Priority | Gap | Effort |
|---|---|---|
| P1 | iOS QA/Staging build configurations + per-env bundle ids | Low |
| P1 | iOS CI build + signing (fastlane match / Xcode Cloud) | Medium |
| P1 | Real app-config backend endpoint (contract = `mock-server/app-config.json`) | Low–Medium (backend) |
| P2 | Universal Links / App Links verification files + iOS entitlement | Low |
| P2 | Push provider wiring (FCM/APNs) | Medium |
| P2 | Maestro flows in CI on an emulator | Medium |
| P3 | Certificate pinning (if threat model requires) | Medium |
| P3 | i18n (strings are centralised per screen but not externalised) | Medium |
| P3 | Resume deep link after login | Low |
