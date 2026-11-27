# Phase 7: Seller tools

**Status:** ✅ Done (2026-11-19). Verified on the iOS simulator (Maestro 6/6, real photo picker).

## 1. Goal
Seller dashboard, product create/edit with variants and photos, stock, received orders.

**Done when:** sellers only ever see their own data (tested).

## 2. What was built
| Deliverable | Files |
|---|---|
| Order lines record their seller + fulfilment state (backfilled) | `src/core/database/migrations/0006_seller_fulfilment.ts`, `orders/data/*` |
| Seller repository: dashboard (open orders, revenue), products CRUD, publish/unpublish/archive, stock, received orders, mark shipped | `src/features/seller/data/sellerRepository.ts` |
| Product rules (title, price, sizes by category, colours, stock, photos, "publish needs a photo") | `seller/model/productForm.ts` |
| Rupee input → integer paise by string arithmetic | `seller/model/rupees.ts` |
| Photo picking: resized/compressed JPEG data URIs stored in the encrypted DB (until S3 uploads) | `seller/model/photoPicker.ts`, `react-native-image-picker` 8.3.0 |
| Screens: dashboard, products (status filter), product editor, received orders, order detail | `seller/screens/*` |
| Seller tabs from config (Dashboard, Products, Orders, Account) with permissions | `config/app-config.json`, `TAB_IDS` |
| Seller-only routes registered only with `seller:manage-products` | `navigation/RootNavigator.tsx` |
| Shared `SwatchPicker` (catalog filter + seller colours), `plus`/`list` icons | `shared/ui/*` |
| iOS purpose strings for photos/camera; removed an empty location string | `ios/BrandApp/Info.plist` |
| API contract | `docs/api/seller.md` |

## 3. How it works
```
Seller (permission seller:manage-products) ─► repository: seller id FROM THE SESSION
  products:  validate (form rules) → ONE transaction: product, variants (matched by size+colour), photos
  orders:    order_items WHERE seller_id = mine  → ship: my pending lines → order shipped when none pending
Buyer catalog sees only status=active of approved sellers (unchanged rule) → published products appear
```

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| Seller id from the session only | No request can target another seller's rows | Seller id as a parameter |
| Per-line fulfilment (multi-seller orders) | Each seller ships their own items; order ships when all are shipped | One status per order |
| Variants matched by (size, colour) on edit | Variant ids in buyers' bags survive edits | Delete-and-recreate |
| Photos as data URIs in the encrypted DB (≤ 6, ~≤ 500 KB each) | No file-system dependency; encrypted at rest; replaced by S3 presigned uploads with the backend | Temp file paths (purged by iOS), plaintext files |
| Publish requires a photo; drafts don't | Buyers never see image-less products; sellers can save work | Same rules for drafts |
| Rupees parsed as strings | `1299.99 × 100` isn't exact in floating point | `parseFloat` |
| Unknown permission/tab → hidden; seller routes not registered for others | Fail closed | Hiding buttons only |

## 5. Security review
Covered by tests: other sellers' products can't be listed, read, edited, published or restocked;
buyers/pending applicants refused at the repository; multi-seller order shows each seller only their
lines and share; a seller without lines can't see or ship an order; photo URLs limited to https or
bounded JPEG/PNG data URIs (no `javascript:`/`data:text/html`); seller routes absent for buyers.
Seller order detail (buyer's address) uses capture protection (Android).

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 387 tests, 56 suites; gates `seller/data` 95% (100% lines), `seller/model` 90% (96.6%) |
| Isolation tests | ✔ see §5 |
| Navigator integration | ✔ seller tabs from config; create → validation → draft → photo (mocked picker) → publish (price 249 950 paise, stock 7, 1 photo); received order → mark shipped → order shipped; buyer can't open seller routes |
| iOS build + pod install (image picker) | ✔ |
| **Maestro `npm run e2e`** | ✔ 6/6 (new: 06-seller-tools) |
| **Real photo picker on simulator** | ✔ system picker ("Select up to 6 photos"), two photos returned resized and shown in the editor |
| Android `assembleStagingRelease` (image picker) | ✔ with `SENTRY_DISABLE_AUTO_UPLOAD=true` (local builds can't upload source maps); first attempt without it failed at the Sentry upload step, not the compile. New script: `npm run android:release:local` |

Found on device and fixed: the price field was under the keyboard after the title (Return now moves to
price). Maestro: a swipe starting low with the number pad open sent the app home (now mid-screen swipes).

## 7. Known gaps and follow-ups
- Photos move to S3 presigned uploads + CDN in the backend phase (`docs/backend/BACKEND_PLAN.md`).
- Per-variant prices (column exists; editor uses one product price).
- Seller cancellations/refunds, return handling, packing slips: with the backend and payments.
- Custom size charts per seller (Phase 3 follow-up).

## 8. How to extend
- New product field: `ProductDraft`/`validateProduct` + tests → repository SQL → editor section.
- New seller tab: id in `TAB_IDS`, screen in `TAB_SCREENS`, entry in `navigation.sellerTabs` (config).
