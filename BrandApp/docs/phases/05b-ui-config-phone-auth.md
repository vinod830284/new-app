# Phase 5b: Premium UI, config-driven app, phone sign-in

**Status:** ✅ Done (2026-11-18). Verified on the iOS simulator (Maestro 4/4).

## 1. Goal
A modern monochrome UI; copy, theme, tabs, filters and listing layout driven by ONE API response with the
backend's exact shape (dummy JSON for now); one-file configuration; a custom header; phone + OTP sign-in
where an existing number signs in to its account (no duplicates); an animated splash; tabs controlled by
permissions from the API; filters in a drawer that new categories can join; reusable, scalable code.

**Done when:** changing `config/app-config.json` changes copy, colours, tab order/visibility and filters
without code changes; no duplicate accounts per number (tested); every flow passes on device.

## 2. What was built
| Deliverable | Files |
|---|---|
| App-config contract v2 (theme, strings, splash, auth countries, navigation, listing) | `config/app-config.json`, `src/core/remoteConfig/remoteConfig.schema.ts`, `useAppConfig()` |
| Same file = dummy API response (mock server) = bundled offline default | `mock-server/server.js` |
| API string overrides over bundled translations (prototype-safe) | `src/core/i18n/i18n.ts` (`applyStringOverrides`, `translateDynamic`) |
| Runtime theme from config | `src/shared/theme/{tokens,themeStore,useTheme}.ts`, `src/app/AppConfigEffects.tsx` |
| Design system: header, icon button, icons, drawer, portal, OTP input, text field with prefix | `src/shared/ui/{AppHeader,IconButton,Icon,Drawer,Portal,OtpInput,TextField}.tsx` |
| Phone + OTP auth (contract, local backend, service, hooks, screen) | `src/features/auth/**`, `src/core/database/migrations/0004_phone_auth.ts`, `docs/api/auth.md` |
| FK-safe table rebuilds in migrations | `src/core/database/migrate.ts` (`foreignKeysOff`) |
| Permissions sent with the user; `can()` reads only that list | `src/features/auth/model/permissions.ts` |
| Dynamic tabs (config + permissions), custom tab bar, fixed screen registry | `src/navigation/{AppTabs,AppTabBar,visibleTabs,routes}.tsx` |
| Grid listing, filter drawer with a renderer registry, brand filter | `src/features/catalog/components/**`, `screens/ShopScreen.tsx` |
| Animated splash (min time from config, capped, reduce motion) + blank native launch screen | `src/app/SplashOverlay.tsx`, `ios/BrandApp/LaunchScreen.storyboard` |
| Reduce-motion hook | `src/shared/hooks/useReduceMotion.ts` |
| API contract docs | `docs/api/*` |

## 3. How it works
```
GET /v1/app-config ──zod (section fallbacks, lenient lists)──► react-query cache (+ MMKV last-known-good)
      │                                                         │
      │  offline / first launch: bundled config/app-config.json ┘
      ▼
useAppConfig('listing' | 'navigation' | 'auth' | 'splash' …)      AppConfigEffects → theme store, i18n overrides

Sign-in: phone ─► requestOtp ─► code ─► verifyOtp ─┬─ existing number → session (that account)
                                                   └─ new number → ticket ─► name ─► completeRegistration
Tabs: config.navigation[mode] ─► visibleTabs(user.permissions) ─► TAB_SCREENS registry
```

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| Extend the existing app-config API rather than a new endpoint | Already cached, offline-safe, force-update aware | A second bootstrap call |
| Product data NOT in the config response | Lists are paginated, filtered and large; the config must stay small and cacheable. The catalog contract has its own endpoints with fixed shapes | Embedding listings in config |
| Config chooses among known screens/fields only | A compromised or buggy config can't create routes or queries | Fully server-driven screens |
| Permissions from the user API, unknown names ignored | Server decides; older apps fail closed | Deriving permissions on the device |
| Account tab always present | Sign-out can never be configured away | Trusting config completely |
| No enumeration at `requestOtp`; profile step only after the code | Proving the number before revealing/creating anything | Asking "new or existing?" first |
| One screen with steps for sign-in | No routes/deep links into a half-finished sign-in | Separate routes |
| Drawer in a Portal under the lock overlay | RN `Modal` would appear above the app lock | `Modal`, drawer libraries (native deps) |
| View-drawn icons | No new native dependency; fits the minimal look | Icon fonts / SVG |
| Splash as an overlay over the starting app | Never delays startup; hides only when ready + min time; capped at 6 s | Blocking splash |

## 5. Security review
- OTP: CSPRNG with rejection sampling, scrypt-hashed at rest, constant-time compare, atomic attempt
  counter, expiry, single use, supersession, cooldown, hourly cap, no enumeration (all tested).
- Registration ticket: random, hashed, single use, 10 minutes; a race to register the same number joins
  the existing account (tested).
- Config: strings can't pollute prototypes or replace whole sections (tested); `security` can't be
  weakened by malformed values; tabs/filters restricted to known ids/fields (tested).
- Release builds never expose codes (`exposeCode` = `__DEV__`; tested).
- ⏭ Backend: SMS provider, SIM-swap/abuse heuristics, device/IP rate limits (`docs/api/auth.md`).

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 327 tests, 49 suites (coverage gates unchanged and met) |
| Contract tests | ✔ bundled JSON is a valid API response; bad sections fall back; unknown tabs/filters dropped; security can't be weakened |
| Migration 0004 | ✔ existing users, sessions and seller links survive the rebuild; FKs back on; UNIQUE phone |
| iOS Debug build (new launch screen) | ✔ |
| **Maestro `npm run e2e`** (iPhone 17 Pro, iOS 26.4) | ✔ 4/4: buyer shopping (phone sign-in, category, drawer size filter, product, save, wishlist link, sign out); wrong code; seller mode + product link; new number registration |
| Screenshots | ✔ splash, code step, grid, filter drawer, product, wishlist reviewed |

Bugs found on device and fixed:
- **Filter drawer: "Show results" ignored taps when the filter list was long.** Content scrolled under the
  footer still won hit-testing. Fix: the scroll area is clipped (`overflow: hidden`) and ends at the footer.
- **Switching to seller mode from Account stayed on Account** (a tab both modes share). Fix: a mode switch
  lands on the new mode's first tab (regression test).
- **"Switch to seller mode" was buried** under region settings (and hidden under the header in tests).
  Moved to right under the profile.
- **Sentry warned on every dev launch** (`wrap` before `init` without a DSN): the dev toast covered
  buttons. Fix: wrap only when Sentry is initialised.
- Maestro on iOS: wait for the dev code before copying; settle scrolls; an element under an opaque header
  counts as "visible" (see `TROUBLESHOOTING.md`).

## 7. Known gaps and follow-ups
- Android: no native changes in this phase; run `assembleStagingRelease` + an Android E2E pass in Phase 8.
- Custom fonts (brand typeface) are a config/asset decision for the brand owner; system font for now.
- Config signing/pinning (backend phase) — the config can now change UI copy, so sign it.
- Seller-defined size charts (Phase 7); more filter fields (material, fit) need repository support.

## 8. How to extend
See `DEVELOPER_GUIDE.md` §5.12c and §7 (change copy/colours/tabs/filters, add a filter category, add a tab).
