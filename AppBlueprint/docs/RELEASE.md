# Release process

## Versioning
- **Marketing version**: `package.json` `version` (SemVer) is the single source of truth.
  - Android reads it in `android/app/build.gradle`.
  - iOS: `npm run version:sync -- <buildNumber>` writes `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION`.
- **Build number**: monotonically increasing; CI uses `github.run_number` (`-PversionCode=` on Android).
- **Release id** (crash reports + analytics): `<bundleId>@<version>+<build>`, `dist` = build number.

## Environments
| Env | Android flavor / app id | iOS configuration | Env file |
|---|---|---|---|
| Development | `dev` · `com.appblueprint.dev` | Debug | `.env.development` |
| QA | `qa` · `com.appblueprint.qa` | Debug-QA / Release-QA (add in Xcode) | `.env.qa` |
| Staging | `staging` · `com.appblueprint.staging` | Debug-Staging / Release-Staging (add in Xcode) | `.env.staging` |
| Production | `prod` · `com.appblueprint` | Release | `.env.production` |

## Cutting a release
1. Bump `package.json` version (SemVer: patch = fixes, minor = features, major = breaking backend contract).
2. `npm run validate` (typecheck, lint, tests with coverage gates).
3. CI → *Run workflow* → environment `production`. The job:
   - injects `SENTRY_DSN` / `POSTHOG_API_KEY` from the GitHub Environment,
   - runs `scripts/check-release-env.js production` (blocks missing DSN/keys, non-HTTPS URLs, debug logging),
   - signs with the upload keystore from secrets (prod builds fail without it),
   - uploads Hermes source maps + native symbols to Sentry for this exact release.
4. Upload the AAB to Play Console (internal → closed → production, staged rollout 10% → 50% → 100%).
   iOS: archive in Xcode (Release) → TestFlight → phased release.
5. Watch the Sentry release health dashboard (crash-free sessions) during rollout.
6. **Only after** the new version is broadly available, raise `minimumVersion` in the app-config backend
   if the old versions must be blocked (security fix, breaking API change).

## Emergency levers (no new binary)
- **Kill switch** a broken feature: set `killSwitches.<feature> = true` in app config.
- **Force update**: raise `update.<platform>.minimumVersion`.
- **Soft nudge**: raise `update.<platform>.latestVersion`.

## Local release builds
```bash
SENTRY_DISABLE_AUTO_UPLOAD=true npm run release:android:staging   # debug-signed, for testing only
```
