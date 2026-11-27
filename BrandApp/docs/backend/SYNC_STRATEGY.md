# Sync, conflicts and cutover: from local SQLite to the API

How the app moves from its local "server" (encrypted SQLite repositories) to the NestJS API, which
data lives where, and what the user sees when two writers disagree. Contract: `docs/api/openapi.yaml`.

## 1. Principle: the server is the source of truth, the app is a cache
The app is **online-first with a read cache**, not an offline-first sync engine. Reasons: prices, stock,
permissions and orders must be decided by the server (money and fraud); a clothing shop has little to do
offline; and a sync engine (CRDTs, outboxes) would be a large risk for no product gain.

| Data | Owner after cutover | On the device |
|---|---|---|
| Catalog (categories, products, facets) | Server | TanStack Query cache only (memory, `staleTime` 60 s) |
| Cart, wishlist, addresses, orders | Server | Query cache only |
| Seller products, received orders, dashboard | Server | Query cache only |
| Session (access + refresh token) | Server issues | Keychain/Keystore (`secureStorage.ts`), sealed by app lock |
| App config | Server (signed) | MMKV cache + bundled default (`config/app-config.json`) |
| Preferences (language, units, formats) | Server profile (later) | MMKV, applied instantly, pushed when online |
| Analytics consent, app-lock setting | Device | MMKV / Keychain (device decisions, never synced) |

The encrypted SQLite database stays for **device-only** data and as a future offline cache; at cutover it
no longer holds business data (§6).

## 2. Reads and cache invalidation
Query keys are already per feature and per user (`catalogKeys`, `wishlistKeys`, `orderKeys`,
`sellerKeys` in `features/*/hooks/*Queries.ts`). With the API:
- Every mutation invalidates the keys it already invalidates today (no change in hooks).
- Responses that return the new state (`Cart`, `SellerProduct`, `ReceivedOrder`, `User`) are written into
  the cache with `setQueryData` to avoid a second request.
- Sign-out and a user switch clear the whole query cache (already done by the session store).
- App config uses `ETag` / `If-None-Match`; product lists use cursors (`nextCursor`), never offsets, so
  inserts don't shift pages.

## 3. Offline behaviour per feature
`OfflineBanner` already shows connectivity. Rules:

| Feature | Offline |
|---|---|
| Browse, product detail, wishlist list, orders list | Show cached data (if any) with the banner; "Try again" on errors |
| Add to bag, wishlist toggle, address edit | Refused with the network message; **no queued writes** (prices/stock may change) |
| Place order | Disabled while offline; retry is safe thanks to the idempotency key (§4) |
| Seller edits | Refused; the editor keeps the form so nothing typed is lost |
| Sign-in / OTP | Needs network |
| App start | Bundled + cached config; session restore keeps the session on network errors (`restore_failed` → "Try again") |

## 4. Writes: idempotency and optimistic concurrency
| Write | Conflict risk | Mechanism (already in the app) | What the user sees |
|---|---|---|---|
| Place order | Double submit, retry after timeout | `Idempotency-Key` header (UUID per checkout attempt) → same order returned | One order, always |
| Place order | Price changed since the bag was shown | `expectedTotalMinor` → `409 price_changed` | Checkout reloads totals and asks again |
| Place order | Stock sold out meanwhile | Compare-and-set decrement → `out_of_stock` + `variantIds` | Lines marked in the bag |
| Seller saves stock | Stock changed by orders meanwhile | `expectedStock` (variant → loaded value) → `409 stock_changed` | Banner "Stock changed", Reload |
| Ship order | Already shipped / cancelled | State check → `409 not_shippable` | Order reloads |
| Wishlist add/remove | Two devices | Idempotent `PUT`/`DELETE` | Last write wins (harmless) |
| Cart quantity | Two devices | Absolute `PUT quantity` (not +1) | Last write wins; server clamps to stock |
| Address edit | Two devices | Whole-object `PUT` | Last write wins (low risk; add `If-Match` later if needed) |
| Refresh token | Two requests refresh at once | Single-flight refresh in `httpClient.ts`; server rotation grace window | Nothing |

## 5. Guest data and account switching
The app requires sign-in before shopping, so there is **no guest cart to merge**. On a user switch, the
cache is cleared and the new user's data is fetched. If a guest mode is added later: keep the guest cart
locally, and on sign-in `POST` each line to `/v1/cart/items` (server clamps to stock), then delete it.

## 6. Cutover plan (feature by feature)
1. Backend implements the contract; CI runs the contract test (`src/test/openapiContract.test.js`) and a
   generated client type-check.
2. Use the existing `apiClient` (`src/core/network/clients.ts`, built on `httpClient.ts`: auth header,
   single-flight refresh) and add one error mapper: response `code` → the existing `AuthError` /
   `OrderError` / `SellerError` classes, so screens keep their messages.
3. For each feature, add `data/http<Feature>Repository.ts` implementing the SAME client contract, and switch
   `features/<name>/data/index.ts` behind a remote-config flag (`dataSource.<feature>: local | api`):
   catalog → wishlist → cart/addresses/orders → seller → auth (last, because it changes sign-in).
4. Run the same repository test suites against both implementations (contract tests for the HTTP client
   use a mock server built from `openapi.yaml`).
5. When a feature is on the API in production for one release, delete its local repository and seed.
6. **Data wiped at cutover:** local users, sessions, OTP challenges, carts, wishlists, addresses, orders,
   products (all dummy). A migration drops these tables; the install guard already clears Keychain
   leftovers. Nothing real is lost because no real data ever lived locally.

## 7. Open questions
- Should the app cache the catalog on disk for faster cold starts (persisted query cache in MMKV)? Not
  needed for launch.
- Preference sync conflict rule (device vs profile): proposal — profile wins on sign-in, device changes
  are pushed immediately.
