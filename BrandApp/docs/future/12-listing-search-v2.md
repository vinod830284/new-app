# Phase 12: Listing & search v2

**Goal:** Help shoppers narrow a growing catalog in seconds.

**Status:** ✅ Done (2026-11-25), record: ../phases/12-listing-search-v2.md

## Features
- Sorts: relevance, popularity (rating count), discount %, price, newest
- Filter chips with result counts; price slider; 'in stock only'; rating ≥ 4★ filter
- Search suggestions while typing (products, categories, brands) and recent searches
- Postgres full-text + trigram search (typo tolerance), highlighted matches
- Recently viewed products (device, synced when signed in)
- Empty-result help: 'did you mean', related categories

## Data & API (backend)
- `products.search_vector` (tsvector) + GIN index; `pg_trgm` index on title
- `GET /v1/search/suggest?q=`; `sort=popular|discount` on `/v1/products`; facet counts in `/v1/catalog/facets`
- `recently_viewed (user_id, product_id, viewed_at)`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Search screen with suggestions; sort sheet; filter counts; recently viewed row on home. | Same on web; desktop: suggestions dropdown under the top-bar search. | — |

## Done when
- [x] p95 search < 300 ms on 50k products (load test)
- [ ] Suggestions appear within 150 ms of typing pause — not measured end to end (server suggest p95 40 ms; clients wait a 250 ms debounce first)
- [x] Sort/filter combos covered by backend e2e tests
- [x] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Full-text quality in Hindi/Hinglish (plan Phase 26)
- Facet counts can get slow: cache per category

## Depends on
- Phase 11
