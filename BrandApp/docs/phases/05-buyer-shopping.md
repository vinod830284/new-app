# Phase 5: Buyer shopping

**Status:** ✅ Done (2026-11-18). Verified on the iOS simulator with Maestro; three bugs found there and fixed.

## 1. Goal
Categories, search, filters (size, colour, price), sort, product detail with variants, wishlist.

**Done when:** every screen has loading, empty and error states; lists are performant.

## 2. What was built
| Deliverable | Files |
|---|---|
| Filters, sort and sort-aware keyset cursors | `src/features/catalog/data/sqliteCatalogRepository.ts` (`listProducts`) |
| Facets: in-stock sizes and colours, price range | same file (`listFacets`) |
| Summaries by id, catalog visibility rule kept | same file (`getSummaries`) |
| Filter state → query (price buckets in paise) | `src/features/catalog/model/shopFilters.ts` |
| Size display order and chart mapping | `model/sizeOrder.ts`; variant choice: `model/variantSelection.ts` |
| Shop screen (search, categories, filters, sort, paging) | `screens/ShopScreen.tsx`, `components/ProductRow.tsx` |
| Product detail (image pager, colour, size with stock, low-stock text) | `screens/ProductDetailScreen.tsx` |
| Wishlist: table, per-user repository, optimistic hooks, heart, screen | `core/database/migrations/0003_wishlist.ts`, `src/features/wishlist/*` |
| Buyer tabs Shop / Wishlist / Settings; ProductDetail route with validated id | `src/navigation/*` |
| Links `shop` (alias `home`), `wishlist`, `products/<id>`; push type `product` | `navigation/linking.ts`, `notificationRouting.ts` |
| Shared UI: multi-select `ToggleChips`, disabled chips; `money(…, {wholeUnits})` | `src/shared/ui/*`, `core/format/formatters.ts` |
| Removed the placeholder Home feature | `src/features/home` (deleted) |

## 3. How it works
```
ShopScreen state ─► toProductFilters (stable, minimal) ─► useProductList (infinite query, key = filters)
                                                        ─► listProducts: VISIBLE rule + filters, bound params
facets(category) ─► chips; selections the category doesn't offer are pruned
Wishlist ids (per user) ─► catalog.getSummaries(ids) ─► only still-visible products are shown
```
- **Size + colour** match ONE in-stock variant (`EXISTS … size IN (…) AND colour IN (…) AND stock > 0`).
- **Cursor** = `{sort, key, id}`; a cursor from another sort order is rejected.
- **Composition without cycles:** catalog doesn't import wishlist. Navigation passes the heart in as
  `renderProductAccessory`; wishlist imports the catalog's public API.

## 4. Decisions
| Decision | Why | Rejected |
|---|---|---|
| Keyset pagination per sort | Stable under inserts, fast at any depth | OFFSET paging |
| Price buckets | Simple, accessible chips; integer paise bounds | Slider (precision issues, harder a11y) |
| Wishlist stores ids only | Product data and visibility come from one place (catalog) | Copying product rows |
| Optimistic heart with rollback | Instant feedback; errors restore the true state | Waiting for the write |
| Route adapters validate `productId` | Links and push payloads are untrusted | Trusting params |
| Inline filter panel | No modal (sensitive-content rule from Phase 2); simple | Bottom sheet |

## 5. Security review
No separate audit. Checks done: every filter value is bound (injection tests for search, sizes and colours);
the wishlist is scoped to the caller's id and checks `wishlist:use` (tests prove one user can't read or delete
another's rows); only visible products can be saved; list sizes are capped (20 filter values, 500 saved items).

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 296/296 tests, 44 suites; new gates `catalog/model` 90%, `wishlist/data` 90% |
| Repository | ✔ size+colour on one variant, price range, both price sorts page every product exactly once, cross-sort cursor rejected, facets, summaries order |
| Screens | ✔ Shop: category → size filter → clear, sort, empty search; Wishlist: list → remove → empty, rollback on failure; navigator: list → detail → save |
| Links | ✔ `products/<id>`, `home` → Shop, `wishlist`, `seller` (parsing against the real config); malformed id → "not available" |
| `format:check`, `bundle:check` | ✔ |
| **On simulator: `npm run e2e`** | ✔ 3/3 (sign in → category → size filter → product → save → wishlist link → sign out; invalid login; seller mode + product link) |
| iOS Debug build, Android `assembleStagingRelease` | ✔ |

Bugs found on the simulator and fixed:
- **Crash (iOS): screen-capture blocking corrupted the view tree.** After leaving Login, walking the
  accessibility tree (Maestro; VoiceOver does the same) aborted with `-[__NSArrayM isHidden]: unrecognized
  selector`: a freed view still in its parent's list. Cause: freeRASP's iOS capture blocking (re-parents the
  window into a secure text field; iOS has no official API). Evidence: crashes in every run past Login with it
  on; none with it off. **Fix:** capture blocking is Android-only (`FLAG_SECURE`, official). On iOS: secure text
  entry is already excluded from captures, the app-switcher cover stays, and a "hide while recording" cover
  (`UIScreen.isCaptured`) is planned for Phase 8. Tests cover both platforms.
- **Category chip needed two taps while the keyboard was up** (nested horizontal ScrollView) → `keyboardShouldPersistTaps="handled"`.
- **Product screen back button read "Main"** (internal route name) → minimal back button.
- Flow robustness (iOS): submit with the keyboard's Go key (autofill bar can swallow a button tap), dismiss
  iOS's "Save Password?" sheet, deep links instead of Android-only `back`, centre elements before tapping.

## 7. Known gaps and follow-ups
- Product images come from a placeholder image service (network); a real CDN arrives with the backend.
- "Add to bag" is visible but disabled until Phase 6.
- Size labels use reference charts; seller-specific charts in Phase 7.

## 8. How to extend
- New filter: add it to `ProductFilters`, to `listProducts` (bound values only), to `ShopFilterState` +
  `toProductFilters`, then a chip row; add a repository test.
- New sort: add it to `ProductSort` and `ORDER` (column and direction from that fixed table only).
