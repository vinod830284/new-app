# Phase 20: Personalisation & recommendations

**Goal:** Show each shopper the products they are most likely to want.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- 'Recommended for you' from views, wishlist, purchases (simple co-occurrence first)
- Similar products (attributes + co-views); 'customers also bought'
- Size recommendation from past purchases and returns
- Personalised home rows (config decides row types, server fills them)

## Data & API (backend)
- `events (user_id, type, product_id, at)` (from analytics pipeline)
- Nightly job builds `product_similarities`, `user_affinities`
- `GET /v1/recommendations?slot=home|pdp|cart`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Recommendation rows on home, product page, bag. | Same. | Toggle/inspect recommendation slots. |

## Done when
- [ ] Click-through on recommendation rows measured vs. 'New in' baseline
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Cold start; privacy (DPDP consent for personalisation)

## Depends on
- Phases 12, 30
