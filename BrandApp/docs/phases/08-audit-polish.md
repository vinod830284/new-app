# Phase 8: Audit and polish

**Status:** ✅ Done (2026-11-19). Verified on the iOS simulator (iPhone 17 Pro, iOS 26.4): Maestro 6/6.
Items that need the user's accounts or decisions are listed in §7.

## 1. Goal
Run the senior audit prompt (`docs/audit/SENIOR_AUDIT_PROMPT.md`) and a security review, fix what the
mobile app can fix, add accessibility checks and the iOS recording cover, and give the app a modern
look: Apple Liquid Glass, with photography on the splash and sign-in screens.

**Done when:** audit findings are fixed or listed with an owner; readiness doc updated; E2E green.

## 2. What was built
| Deliverable | Files |
|---|---|
| Audit run 1 (8.0/10) recorded | `docs/audit/AUDIT_2026-11-19_before.md` |
| Session restore: sign out only when the server says the session is invalid; otherwise "Try again" | `auth/model/authService.ts`, `sessionStore.ts` (`restore_failed`), `navigation/RootNavigator.tsx` |
| Turning app lock off needs authentication | `authService.disableAppLock` |
| OTP limits checked + written in one transaction; canonical Indian numbers; registration race handled | `auth/data/localAuthRepository.ts`, `auth/model/phone.ts` |
| Repository **contracts** per feature (no user parameter) + session-bound adapters | `features/*/model/*Repository.ts`, `features/*/data/index.ts` |
| Orders: `price_changed` guard (`expectedTotalMinor`), only purchased lines leave the bag | `orders/data/orderRepository.ts`, `CheckoutScreen.tsx` |
| Seller: stock compare-and-set (`stock_changed` + reload banner), image host/magic-byte checks | `seller/data/sellerRepository.ts`, `seller/model/productForm.ts` |
| Config hardening: protected copy namespaces, size caps, contrast check, store-URL allow-list, tab permissions in code, prototype-safe overrides | `core/remoteConfig/remoteConfig.schema.ts`, `core/i18n/i18n.ts`, `navigation/visibleTabs.ts` |
| iOS recording/mirroring cover (local pod) | `ios/LocalPods/BrandPrivacyCover/*`, `core/security/screenProtection.ts` |
| Accessibility scanner (13 screens) + WCAG contrast tests | `src/test/a11y.ts`, `navigation/accessibility.test.tsx`, `shared/theme/contrast.ts` |
| Lint: type-aware `no-floating-promises`; shared/ui keeps both boundary rules | `.eslintrc.js` |
| CI: code-map check, Android debug build on PRs, always-on release gate, placeholder hosts refused in production | `.github/workflows/ci.yml`, `scripts/check-release-env.js` |
| **Glass UI**: `GlassSurface` (Liquid Glass on iOS 26+, frosted fallback elsewhere), `GlassActionBar`, `PhotoBackdrop` | `shared/ui/GlassSurface.tsx`, `GlassActionBar.tsx`, `PhotoBackdrop.tsx`, tokens `glass` + `onImage` |
| Glass applied: floating tab bar, filter drawer, add-to-bag / checkout / place-order bars, wishlist hearts on photos, sign-in card, splash tagline | `navigation/AppTabBar.tsx`, `shared/ui/Drawer.tsx`, `catalog/…/ProductDetailScreen.tsx`, `orders/screens/*`, `wishlist/components/SaveButton.tsx`, `auth/screens/LoginScreen.tsx`, `app/SplashOverlay.tsx` |
| Splash + sign-in photography (placeholders) | `src/assets/images/{splash,login}.jpg`, `src/assets/images.ts` |
| Light status bar over photos (`UIViewControllerBasedStatusBarAppearance` = false so `StatusBar` works) | `ios/BrandApp/Info.plist` |

## 3. How it works (glass)
```
GlassSurface
  iOS 26+  → LiquidGlassView (UIGlassEffect), colourScheme = theme, tint = theme background × glass.tint
  else     → View: theme surface × 0.9 opacity + light rim + soft shadow   (no blur library needed)
  tone="onImage" → dark glass for white text on photos (both themes)
```
Text never sits on bare glass without a tint: contrast stays at the theme's (tested) levels.

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| `@callstack/liquid-glass` 0.8.2 for native glass | Real Apple material (refraction, touch response), New Architecture, tiny | Hand-made blur (looks dated), `@react-native-community/blur` (no Liquid Glass) |
| Frosted fallback without a blur library on Android / older iOS | One fewer native dependency; readable; looks clean | Android RenderEffect blur (cost, device variance) |
| Tab bar and action bars float **in the layout** (not over content) | Content never hides behind them; no per-screen bottom padding; E2E stays stable | Absolute bars over scrolling content |
| Photos bundled, not downloaded | Splash must work offline and instantly | Remote URLs in config (possible later via the image allow-list) |
| Photo colours fixed (`onImage` tokens), not theme colours | The photo doesn't change with the theme | Theme text colours over photos |

## 5. Security review
Second review (PASS WITH RISKS): every mobile-fixable item done. Backend rules recorded in
`docs/backend/BACKEND_PLAN.md` ("Rules from the Phase 8 security review"): identity from the token,
admin-only seller approval, OTP limits per device/IP + attestation, signed config + pinning, stock
compare-and-set, image re-encoding. The glass work adds no data flow; photos are bundled assets.

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 417 tests, 60 suites (new: `color.test.ts`), coverage gates, code-map check |
| `npm run format:check` | ✔ |
| iOS Debug build (Liquid Glass pod + Info.plist change) | ✔ |
| Android `assembleStagingRelease` | ✔ (before the glass work; the glass package is iOS-only, plain View on Android) |
| **Maestro `npm run e2e`** | ✔ 6/6. 01 first failed: Sign out is the last item and can't be centred above the taller tab bar → flow now requires it fully visible instead |
| Screenshots | Splash (photo + glass tagline), sign-in (photo + glass card, white status bar), shop (floating glass tab bar, glass hearts), filter drawer (rounded glass panel), product (glass add-to-bag bar) |

Found on the simulator and fixed: an absolutely-filled `<Image>` rendered at its intrinsic size
(zoomed-in photo) → `PhotoBackdrop` puts the image in a 100 % box; the status bar stayed dark because
`UIViewControllerBasedStatusBarAppearance` was true.

## 7. Known gaps and follow-ups
- **User:** Sentry + PostHog keys per environment; analytics consent default (DPDP: opt-in?); production
  SMS provider; brand photos (replace the two placeholders) and typeface.
- **Apple account:** iOS QA/Staging configurations and iOS CI.
- Maestro in CI; physical-device checks (recording cover, biometrics, RASP release, VoiceOver/TalkBack).
- Android glass is the frosted fallback by design; check it on a real Android phone.
- Optional: re-run the senior audit for an "after" score.

## 8. How to extend
- New glass surface: wrap content in `<GlassSurface>` (add `tone="onImage"` over photos). Don't put
  theme text on `effect="clear"` without a tint.
- New sticky bottom action: `<GlassActionBar>` (handles the safe area) and drop `bottom` from `Screen` edges.
- New photo screen: `<PhotoBackdrop source={images.x} scrim={onImage.scrim} />` + `<StatusBar barStyle="light-content" />`.
- Replace photos: same file names in `src/assets/images/`, ~1080×1920 JPEG, under 400 KB.
