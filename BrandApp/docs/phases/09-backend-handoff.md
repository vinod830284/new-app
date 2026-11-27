# Phase 9: Backend hand-off (+ glass UI v2)

**Status:** ✅ Done (2026-11-19). Contract lint clean, contract test green, Maestro 6/6 on iOS with the
new UI.

## 1. Goal
Give the NestJS developer everything needed to build the API without guesswork: a machine-readable
contract generated from the app's repository interfaces, and a plan for sync, conflicts and cutover.
The user also asked for a better-looking app: glass everywhere and a refreshed UI and palette.

**Done when:** every repository method maps to an API operation (tested); conflicts have a defined
mechanism and UI; the cutover can happen feature by feature.

## 2. What was built
### Backend hand-off
| Deliverable | Files |
|---|---|
| OpenAPI 3.1 contract: 40 operations, 37 linked to repository methods via `x-repository-method`; error codes; money; bearer auth; admin endpoints; presigned photo uploads | `docs/api/openapi.yaml` |
| Contract test: every contract method has an operation (and no stale ones); placeOrder needs `Idempotency-Key` + `expectedTotalMinor`; no user/seller id params outside admin | `src/test/openapiContract.test.js` |
| Sync, offline, conflict and cutover plan | `docs/backend/SYNC_STRATEGY.md` |
| API docs synced with the code (orders: header idempotency key, `price_changed`, partial cart removal) | `docs/api/orders.md`, `docs/api/README.md` |

### Glass UI v2
| Deliverable | Files |
|---|---|
| New palette: warm stone light theme / deep ink dark theme, plus three **ambient** colours per theme (config-driven, schema-validated) | `config/app-config.json`, `remoteConfig.schema.ts`, `shared/theme/tokens.ts` |
| `AmbientBackground`: soft radial colour glows behind every screen (react-native-svg) so the glass has something to refract | `shared/ui/AmbientBackground.tsx`, `shared/ui/Screen.tsx` |
| **Floating** glass tab bar over the content + `FloatingBarInset` so lists and sticky bars clear it | `navigation/AppTabBar.tsx`, `navigation/AppTabs.tsx`, `shared/ui/FloatingBarInset.tsx` |
| Header without a background; back button in a glass circle, actions in a glass capsule (iOS 26 style) | `shared/ui/AppHeader.tsx` |
| `GlassCard` for sections (Account/settings); frosted translucent rows/cards (products, bag lines, addresses, orders, seller lists, dashboard) | `shared/ui/GlassCard.tsx`, `glass.frosted` token, feature components |
| Rounder design: radii 12/18/26, pill buttons (labels shrink instead of wrapping), translucent inputs and chips | `tokens.ts`, `Button.tsx`, `TextField.tsx`, `ChoiceChips.tsx`, `ToggleChips.tsx`, `OtpInput.tsx` |

## 3. How it works
```
App (repository contracts)  ── x-repository-method ──►  openapi.yaml  ◄── NestJS controllers
        │ data/index.ts (local today, HTTP per feature behind a flag later: SYNC_STRATEGY §6)
Screen ─► AmbientBackground (theme ambient1..3) ─► content ─► glass: GlassSurface / GlassCard / tab bar
```

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| Hand-written OpenAPI + contract test | The repository interfaces are the truth; a test keeps the spec honest without codegen tooling | Generating from TS types (loses rules, examples, error codes) |
| Online-first with a read cache, no offline write queue | Prices, stock and permissions are server decisions; little value offline | Offline-first sync engine |
| Optimistic concurrency only where money/stock are at stake (`expectedTotalMinor`, `expectedStock`, idempotency) | Last-write-wins is harmless for wishlist/cart quantity/addresses | ETags on every resource |
| Admin approval endpoints in the contract but not callable from the app | Seller approval is an admin-web action (Phase 8 security review) | App-side approval |
| Ambient colours in the theme config | Brand can retune the look without a release | Hard-coded gradients / bundled images |
| Native glass for bars, headers and section cards; translucent "frosted" fill for list rows | Dozens of native glass views in a long list cost frames; rows still show the colour field | Native glass on every row |
| Floating tab bar with an inset context | Content scrolling under glass is what makes it look like glass | In-flow bar (looked flat) |

## 5. Security review
The contract encodes the server rules: identity from the token only (tested: no user/seller id params),
admin endpoints separated, OTP `devCode` documented as dev/QA only, signed config + ETag, idempotent
order placement, compare-and-set stock, presigned uploads with server-side re-encoding. The UI work adds
no data flow; ambient colours are validated like other theme colours (opaque `#RRGGBB`), and text never
sits on ambient colour without a surface.

## 6. Verification
| Check | Result |
|---|---|
| `npx @redocly/cli@1 lint docs/api/openapi.yaml` | ✔ valid, 0 errors, 0 warnings |
| Contract test | ✔ 5/5; a deliberately removed mapping (`WishlistRepository.remove`) made it fail, then restored |
| `npm run validate` | ✔ 422 tests, 61 suites; `format:check` ✔ |
| iOS Debug build (react-native-svg pod) | ✔ |
| Android `assembleDevDebug` (react-native-svg) | ✔ |
| Maestro `npm run e2e` with the floating tab bar | ✔ 6/6 |
| Screens checked on the simulator | Shop, filter drawer, product, bag, account (light) and account (dark) |

## 7. Known gaps and follow-ups
- Backend implementation itself (NestJS) and the HTTP repositories per feature (SYNC_STRATEGY §6).
- Payments (Razorpay) operations are not in the contract yet (added with the payments work).
- A mock server generated from `openapi.yaml` for HTTP-repository tests.
- Android look checked only by build; check the frosted fallback on a real phone.

## 8. How to extend
- New repository method → add the operation with `x-repository-method` (the contract test fails until you do).
- Server-only method → list it under `x-server-internal`.
- New screen → use `Screen` (ambient background comes free); sections in `GlassCard`; list rows with the
  `glass.frosted` fill; sticky buttons in `GlassActionBar`; tab-root lists add `useFloatingBarInset()` to
  their bottom padding.
