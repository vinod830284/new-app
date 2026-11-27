# Roadmap

Clothing marketplace app with buyer and seller roles. **Mobile first** with dummy data in an
encrypted local SQLite database. The **NestJS backend** follows once the mobile app is complete.
Every phase ends with a working, tested app.

## Product decisions (2026-11-18)

| Topic | Decision |
|---|---|
| Brand | Placeholder brand. Everything brand-specific lives in `brand.config.json` (see README → Rebranding). |
| Languages | English at launch. i18n infrastructure from day one, so a new language = a new translation file. |
| Currency | Indian Rupee (INR, `en-IN` grouping: ₹1,23,456.00). Money is stored as integer paise + currency code, so more currencies can be added without data changes. |
| Accounts | One account per person with a **role switcher**. Everyone is a buyer; a buyer can apply to become a seller. |
| Seller approval | Required. Seller status: `pending → approved / rejected` (later `suspended`). Only approved sellers can list products. |
| Sign-in methods | **Phone + OTP** (since Phase 5b): an existing number signs in to its account, a new number creates one after the code. Google and Apple are built behind remote flags (`authGoogle`, `authApple`, off). Email + password was removed. |
| User preferences | Language, currency, time zone, date format, 12/24 h, first day of week, size system (IN/UK/US/EU), measurement unit (cm/in). Device defaults now, synced from the user's backend profile later. |
| Security target | OWASP MASVS L1 across the app, plus selected L2 controls: encrypted DB, root/jailbreak/tamper detection, screen protection, app lock, biometrics. |
| Backend | NestJS, after the mobile app is complete. Repository interfaces now; API implementations swap in later. |

## Phases

| # | Phase | Status | Done when |
|---|---|---|---|
| 0 | **Foundation**: project from AppBlueprint, single brand file, brand guard, per-env identities | ✅ Done | Editing `brand.config.json` + `npm run brand:apply` rebrands app, iOS and Android; checks green |
| 1 | **Secure local storage**: SQLCipher-encrypted SQLite with its key in Keychain/Keystore, versioned migrations, repository interfaces, seeded dummy data | ✅ Done | DB file unreadable without the key; migration + repository tests |
| 2 | **Security hardening**: root/jailbreak/tamper/debugger detection, screenshot/recording protection on sensitive screens, app-switcher privacy, inactivity auto-lock, biometric unlock | ✅ Done | MASVS checklist with evidence |
| 3 | **Preferences and localisation engine**: i18next with typed keys, INR formatting, time zones, date/time formats, size systems, settings screen | ✅ Done | No screen formats dates, money or sizes itself |
| 4 | **Accounts and roles**: sign up/in (email+password), password hashing, sessions, role switcher, seller application + approval states, permission checks, hidden OTP/Google/Apple flows behind flags | ✅ Done | Buyer can never reach seller screens or data (tested) |
| 5 | **Buyer shopping**: categories, search, filters (size/colour/price), product detail with variants, wishlist | ✅ Done | Every screen has loading/empty/error states; performant lists |
| 5b | **Premium UI and config-driven app**: monochrome design system, one app-config response (theme, copy, tabs, filters, listing), phone + OTP, dynamic tabs by permission, filter drawer, splash | ✅ Done | Config changes UI without code; no duplicate accounts; Maestro 4/4 |
| 6 | **Cart and orders (dummy)**: cart, addresses, place order, order history | ✅ Done | Totals computed in integer paise, tested |
| 7 | **Seller tools**: dashboard, product CRUD with variants and photos, stock, received orders | ✅ Done | Sellers only ever see their own data |
| 8 | **Audit and polish**: run the senior audit prompt, fix findings, E2E flows, accessibility, glass UI | ✅ | Findings fixed, readiness doc updated |
| 9 | **Backend hand-off**: OpenAPI contract from repository interfaces, sync/conflict strategy (+ glass UI v2) | ✅ Done | NestJS team can start without guesswork |
| 10 | **Backend build + cutover**: NestJS API from `openapi.yaml`, HTTP repositories feature by feature behind a flag (`docs/backend/SYNC_STRATEGY.md`), Razorpay | ✅ Done (Razorpay moved to Phase 11) | App, web and admin run on the local API + Postgres; Maestro 6/6 against the backend |
| 11 | **Commerce experience v1**: MRP + discount %, ratings, search-first home with category strip, banner carousel and curated rows (config-driven), better tab bar with vector icons, web to match (see `docs/COMMERCE_ROADMAP.md`) | ✅ Done | Mobile and web show the same commerce home and cards; tests + Maestro green |
| 12 | **Listing & search v2**: sorts (relevance, popular, newest, price, discount), facet counts, rating and in-stock filters, search suggestions with "did you mean", recent searches, Postgres full-text + trigram search, recently viewed (see `docs/future/12-listing-search-v2.md`) | ✅ Done | p95 search 130 ms worst at 50k products; 62 backend tests; mobile validate and web tests green; Maestro 7/7 |
| 13–31 | **Future phases** (product page, checkout, payments, tracking, returns, reviews, notifications, personalisation, seller center & finance, admin ops, CMS, promotions, search infra, production readiness, performance, security & compliance, analytics, localisation) — one file each in [`docs/future/`](future/README.md) | ideas | Reviewed and reordered by the user before each starts |

## Phase 1 decisions and follow-ups (2026-11-18)
- **Key format**: a random 256-bit key is passed as a 64-hex passphrase (SQLCipher applies PBKDF2). This
  doesn't weaken security, but switching to raw-key mode later would change the effective key and trigger a
  rebuild. Measure database open time on a low-end Android phone in Phase 8 and decide **before** real data exists.
- **Recovery**: the database is deleted only when the key was just generated **and** SQLite reports
  NOTADB. Any other failure is shown to the user and never "fixed" by deleting data.
- **Follow-ups**:
  - **Phase 4**: logout/account switch must wipe or per-user-scope user data (`destroyDatabase()` exists).
    Unsynced local writes need sync-before-wipe.
  - ~~**Phase 2**: decide the Keychain accessibility level if background sync is planned~~ Decided in Phase 2: keep `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (no background sync planned).
    (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`). On Android, `accessible` has no effect.
  - **Before release**: delete `-journal`/`-wal`/`-shm` alongside the database on recovery (needs a native
    file helper).

## Phase 2 decisions and follow-ups (2026-11-18)
Details and the full security review are in [`phases/02-security-hardening.md`](phases/02-security-hardening.md).
- **Phase 4 (must):** wrap the session refresh token with the app-lock secret. Add capture protection to account screens.
- **Phase 6:** gate checkout on freeRASP critical checks; block overlay windows on payment screens.
- **Backend:** signed remote config and certificate pinning; per-threat kill switches with expiry.
- **Phase 8:** verify screenshot blocking, biometric unlock and release-mode freeRASP on physical devices.
- **Before release:** set `RASP_*` in CI environments (staging/prod refuse to start without them); disclose
  freeRASP (Talsec) and Sentry security telemetry in the privacy policy and store data-safety forms.

## Phase 4–5 decisions and follow-ups (2026-11-18)
Details: [`phases/04-accounts-roles.md`](phases/04-accounts-roles.md), [`phases/05-buyer-shopping.md`](phases/05-buyer-shopping.md).
- Pure-JS scrypt took over 60 s on Hermes; hashing now runs natively (`react-native-quick-crypto`, same
  output, no migration): sign-in ≈2 s on the simulator. Measure on a low-end Android phone in Phase 8.
- iOS screen-capture blocking removed (it crashed accessibility on iOS 26); Android keeps `FLAG_SECURE`.
  **Phase 8:** hide sensitive content while the screen is recorded/mirrored on iOS (`UIScreen.isCaptured`).
- Phase 1's "per-user data on account switch" follow-up: user data (wishlist, sessions) is keyed by user id
  and every query is scoped to the caller; the query cache is cleared on sign-out.
- **Backend:** throttling instead of hard per-account lockout, rotation grace window, absolute session cap,
  short-lived memory-only access token, server-side `seller:*` checks, argon2id.

## Important constraint
Until the NestJS backend exists, sign-in is verified **on the device** against the encrypted local
database. That is acceptable for dummy data but is not account security: a device cannot protect
accounts from its own owner. The auth service sits behind an interface so the backend
implementation (JWT + refresh, server-side role checks) replaces it without UI changes.
