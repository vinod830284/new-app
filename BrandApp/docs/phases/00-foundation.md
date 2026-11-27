# Phase 0: Foundation

**Status:** ✅ Done (2026-11-18)

## 1. Goal
Create the clothing-app project from the verified AppBlueprint foundation. Make the brand changeable by
editing **one file**, and give each environment its own identity.

**Done when:** editing `brand.config.json` + `npm run brand:apply` rebrands the app, iOS and Android, and
all checks are green.

## 2. What was built
| Deliverable | Files |
|---|---|
| Fresh React Native 0.88 CLI project (clean native names), with the AppBlueprint JS layer, tooling, CI and docs | `BrandApp/` |
| Single brand file | `brand.config.json` |
| Typed brand loader + per-environment identity | `src/core/config/brand.ts` (+ test) |
| Android reads the brand directly | `android/app/build.gradle` (flavors, `envIdentity`), `AndroidManifest.xml` (`${urlScheme}`, `${deepLinkHost}`) |
| iOS sync + drift check | `scripts/apply-brand.js`, `scripts/check-brand.js`, `scripts/lib/brand.js`; `Info.plist` uses `$(APP_DISPLAY_NAME)` / `$(APP_URL_SCHEME)` |
| Brand colours in the theme | `src/shared/theme/tokens.ts` |
| Demo product feature removed; branded Home placeholder | `src/features/home/` |
| Remote flags for hidden sign-in methods; future kill switches | `src/core/remoteConfig/remoteConfig.schema.ts` (`authPhoneOtp`, `authGoogle`, `authApple`, `checkout`, `sellerOnboarding`) |
| AI/dev workflow: code map, rules, skills, agents, permissions | `docs/CODEMAP.md` (`npm run codemap`), `AGENTS.md`, `CLAUDE.md`, `.claude/skills/*`, `.claude/agents/*`, `.claude/settings.json` |
| Roadmap with product decisions | `docs/ROADMAP.md` |

## 3. How it works
```
brand.config.json ─┬─► src/core/config/brand.ts (zod-validated) ─► JS: names, scheme, host, theme colours
                   ├─► android/app/build.gradle (JsonSlurper)  ─► applicationId, app_name, scheme, host per flavor
                   └─► scripts/apply-brand.js                  ─► iOS PRODUCT_BUNDLE_IDENTIFIER / APP_DISPLAY_NAME /
                                                                   APP_URL_SCHEME per build configuration
scripts/check-brand.js (validate + CI): no brand literals in src/, iOS in sync
```
Per-environment identity (the same rule in all three places):

| Environment | App id | Name | Scheme | Link host |
|---|---|---|---|---|
| development | `<id>.dev` | `<Name> Dev` | `<scheme>-dev://` | `dev.<host>` |
| qa (Android) | `<id>.qa` | `<Name> Qa` | `<scheme>-qa://` | `qa.<host>` |
| staging (Android) | `<id>.staging` | `<Name> Staging` | `<scheme>-staging://` | `staging.<host>` |
| production | `<id>` | `<Name>` | `<scheme>://` | `<host>` |

## 4. Decisions
- **React Native CLI, not Expo** (user requirement): native projects are committed and owned.
- **Fresh `init` instead of renaming AppBlueprint**: renaming Xcode targets and Android packages is
  error-prone; the internal native name `BrandApp` never reaches users.
- **Gradle reads the JSON directly**; iOS needs a sync script because `project.pbxproj` can't read JSON.
- **Separate URL schemes per environment**, so side-by-side installs don't fight over links.
- **The code map is generated and checked in CI**, so it can't go stale.

## 5. Security review
Not run separately for this phase; the Phase 1 and 2 reviews cover the configuration they touch.

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` (typecheck, lint, brand check, tests) | ✔ 80/80 tests at phase end |
| `npm run bundle:check` | ✔ |
| Rebrand drill: change the brand file → check fails → `brand:apply` → check passes → restore | ✔ iOS project restored byte-identical |
| `pod install` then `brand:check` | ✔ (script compares values, not CocoaPods' formatting) |
| Android `assembleStagingRelease` | ✔ id `com.dummybrand.app.staging`, name "Dummy Brand Staging", scheme `dummybrand-staging`, host `staging.dummybrand.example.com` |
| iOS Debug simulator build | ✔ bundle id `com.dummybrand.app.dev`, name "Dummy Brand Dev", scheme `dummybrand-dev` |

Bugs found during verification and fixed: the brand check reported "in sync" when its pattern matched
nothing (it now fails loudly), and `pod install` reformatting caused false drift (values are now
compared by meaning).

## 7. Known gaps and follow-ups
- iOS has only Debug (development) and Release (production) configurations. QA and Staging configurations
  are still to be added in Xcode; the `Podfile` mapping and `apply-brand.js` are ready for them.
- `applicationId` and `urlScheme` must not change after the first store release.

## 8. How to extend
- Rebrand: follow the `rebrand` skill (`.claude/skills/rebrand/SKILL.md`).
- New brand field: add it to `brand.config.json` and `brandSchema`. If native code needs it, extend
  `scripts/lib/brand.js` (iOS) and `build.gradle` (Android). Add it to `check-brand.js` if it must never
  be hard-coded.
