# Phase 12: Listing & search v2

**Status:** ✅ Done (2026-11-25). Backend, mobile and web; benchmark p95 under 300 ms at 50k products; Maestro 7/7 against the backend.

## 1. Goal
Help shoppers narrow a growing catalog in seconds. Done when: p95 search under 300 ms on 50k products,
suggestions appear within 150 ms of a typing pause, sort/filter combinations covered by backend e2e tests,
and tests, Maestro and docs updated (`../future/12-listing-search-v2.md`).

## 2. What was built
| Area | Deliverable | Where |
|---|---|---|
| Contract | `ProductSort` (relevance, popular, newest, price_asc, price_desc, discount); `minRating` and `inStock` on `listProducts`; `/v1/catalog/facets` counts; `GET /v1/search/suggest`; `GET/POST /v1/me/recently-viewed`. Redocly lint clean | `docs/api/openapi.yaml` |
| Backend data | Migration `20261125114352_search_v2`: `pg_trgm`, `products.discount_bps` (generated), `products.search_vector` (title A, brand + category B, description C) kept by triggers, GIN indexes (search vector, title trigram), indexes `(rating_count, id)` and `(discount_bps, id)`, `recently_viewed` table | `../../../backend` (migration `20261125114352_search_v2`) |
| Backend search | A product matches on full-text OR trigram `word_similarity` ≥ 0.5 OR substring. Every sort is keyset-paginated; relevance cursor is `(score, id)` | `../../../backend` |
| Backend recently viewed | Auth controller, newest first, max 20 | `../../../backend` (recently-viewed controller) |
| Benchmark | 50k synthetic products in `brandapp_test`, removed afterwards | `../../../backend/scripts/bench-search.ts` (`npm run bench:search`) |
| Backend tests | 62 tests, 29 new | `../../../backend/test/search.e2e-spec.ts` |
| Mobile | Sort sheet (6 sorts; Relevance only while searching); filter counts "M (12)"; Customer rating group (Any, 4★ & above, 3★ & above); In stock switch, via config filter types `rating` and `toggle` | `config/app-config.json`, `SortSheet` |
| Mobile search | New `Search` screen (route `Search`) from the home search bar and header icon: debounced suggestions, recent searches (last 10, removable, Clear all), "Did you mean", related categories on empty results. Inline shop search field removed | `BrandApp` (Search screen, route `Search`) |
| Mobile recently viewed | Device store (max 20) + server sync on sign-in (device views uploaded; a list from another account on the same phone is dropped); "Recently viewed" home row; local SQLite migration `0008_recently_viewed` | `BrandApp` (home row, local migration) |
| Mobile data | Local repository implements all sorts, filters, facets and suggest, with a typo fallback. `CatalogRepository.listFacets` takes `{categoryId?, search?}` | `BrandApp` (catalog repository) |
| Mobile analytics | `search_submitted`, `search_suggestion_opened` | `BrandApp` analytics events |
| Web | Desktop suggestion combobox under the top-bar search (ARIA combobox and listbox, keyboard navigation, live region); phone search view; sort select (desktop) and radio sheet (phone); filter counts with aria labels; Any rating; In stock switch; recently viewed rail (localStorage + server); sort and filters in the URL (`q, cat, size, colour, brand, min, max, rating, stock, sort`); colour literals moved to `:root` tokens | `../../../web` |
| Maestro | New flow `07-search-and-sort.yaml` (search "kurta", swipe, Kurtas category suggestion, sort price low to high) | `BrandApp/e2e/maestro/` |

## 3. Decisions
| Decision | Why |
|---|---|
| Typo hits are still listed in suggest, with `didYouMean` alongside them (not hidden) | Shoppers see the real matches and the correction together |
| Relevance uses a `(score, id)` cursor; every sort is keyset-paginated | Pagination for every sort; rationale not recorded beyond this |
| Search matches full-text OR trigram `word_similarity` ≥ 0.5 OR substring | Full-text plus typo tolerance; rationale not recorded beyond this |
| Web sort and filters live in the URL (`q, cat, size, colour, brand, min, max, rating, stock, sort`) | Not recorded |
| Rating and in-stock filters come from the app config (`rating`, `toggle` filter types) | Not recorded |
| Search goes through its own Search screen; inline shop search removed | Not recorded |
| Product `newest` cursors are built in SQL as UTC text | Avoids the timestamptz shift in JS (see PROJECT_CONTEXT gotchas) |

## 4. Verification
| Check | Result |
|---|---|
| Backend benchmark `npm run bench:search` (50k products, `brandapp_test`) | Search and list worst p95 130 ms; unfiltered facets 242 ms (was 449 ms; full scan over 100k variants); facets with search 70 ms; suggest 40 ms |
| Backend tests | ✔ 62 tests (29 new in `test/search.e2e-spec.ts`) |
| didYouMean | ✔ "kurat" → "kurta", "jens" → "jeans", "indigo kurat" → "indigo kurta"; none for "zzqxj" |
| Contract | ✔ Redocly lint clean |
| Mobile `npm run validate` | ✔ 511 tests, 71 suites, coverage gates |
| Maestro `npm run e2e` (against the backend) | ✔ 7/7 |
| Web | ✔ 30 vitest tests; `tsc` + build green; headless-Chrome check (phone, desktop, dark): 9/9 steps OK, no console errors |
| design-guardian review | 20 findings (mostly web wording, a11y, touch targets) fixed; mobile text rows raised to 44pt tap areas |
| Fixed during verification | Phone search view layout: back button was centred against the suggestion list; fixed with a CSS grid |

## 5. Gaps → next phases
- Hindi and Hinglish search quality → Phase 26.
- Facet cache per category if the catalog grows → not assigned to a phase yet.
- "Did you mean" wording is English only on web → Phase 31.
- Suggestion timing: server suggest measured at 40 ms; the 150 ms "typing pause to suggestions" check end to end in the app is not verified.
- Open issue: timestamptz values read in JS can shift when the DB session timezone is not UTC (IST here). Product `newest` cursors are safe; other JS-side `createdAt` values not checked.
