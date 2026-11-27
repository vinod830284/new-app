---
name: verify
description: Run BrandApp's verification ladder (typecheck, lint, brand/codemap checks, tests, production bundle, Android release build, iOS simulator build) and interpret failures using known pitfalls. Use before declaring work done or when a build fails.
---

# Verification ladder

Run cheapest first; stop and fix at the first failure.

| Step | Command | Time |
|---|---|---|
| 1 | `npm run validate` (typecheck, lint, brand:check, codemap:check, tests + coverage) | ~30s |
| 2 | `npm run format:check` | ~3s |
| 3 | `npm run bundle:check` (Metro production bundle) | ~30s |
| 4 | `cd android && SENTRY_DISABLE_AUTO_UPLOAD=true ./gradlew assembleStagingRelease` (run in background) | 2–10 min |
| 5 | `cd ios && bundle exec pod install && cd .. && npm run brand:check`, then `xcodebuild -workspace ios/BrandApp.xcworkspace -scheme BrandApp -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath <scratch>/dd build` (run in background) | 5–15 min |

Steps 4–5 are needed only when native code, dependencies, Gradle/Xcode/Podfile config or `brand.config.json` changed.
Write build logs to a scratch directory, not the repo.

## Known pitfalls
- **Jest passes but the app doesn't bundle**: Jest loads CommonJS builds. Always run step 3 after adding a dependency.
  Zod 4 requires `@babel/plugin-transform-export-namespace-from` (already configured).
- **R8**: `-keepresources` is not an R8 rule. Keep resources via `android/app/src/main/res/raw/keep.xml` (`tools:keep`).
- **Release builds try to upload to Sentry**: set `SENTRY_DISABLE_AUTO_UPLOAD=true` locally; CI provides `SENTRY_AUTH_TOKEN`.
- **Prod release refuses to build**: intended without `APP_UPLOAD_STORE_FILE` signing props (only `*ProdRelease` is blocked).
- **`pod install` rewrites `project.pbxproj`** (sorts keys, quotes values). `brand:check` compares values, so it should
  stay green; if not, run `npm run brand:apply`.
- **Open handles in Jest**: test QueryClients need `gcTime: Infinity` for queries AND mutations (`src/test/renderWithProviders.tsx`).
- **Wrong environment on iOS** (e.g. a Debug build says `staging`): react-native-config prefers the machine-wide
  `/tmp/envfile`, which other projects' scheme pre-actions write. Build with the **BrandApp scheme**: its pre-action
  writes the right file, and the "Verify react-native-config environment" phase fails the build on any mismatch.
  See `docs/TROUBLESHOOTING.md`.
- **Node**: RN 0.88 expects Node ≥ 22.11 (`.nvmrc`).

## Report format
List each step as ✔ or ✖ with the command, plus anything skipped and why. Never claim a step passed without running it.
