# Phase 13: Product page v2

**Goal:** Remove every doubt before 'Add to bag'.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Pinch-to-zoom gallery, full-screen viewer, video support later
- Size chart per category (seller-provided, admin defaults), 'fits true to size' hint from reviews
- Delivery estimate by PIN code (serviceability + days); COD availability per PIN
- Offers block (bank/UPI offers from Phase 25), return policy summary
- Similar products and 'complete the look'
- Stock urgency ('only 2 left'), notify-me when back in stock

## Data & API (backend)
- `size_charts (category_id | product_id, rows jsonb)`
- `serviceable_pincodes (pincode, days_min, days_max, cod)`
- `GET /v1/delivery-estimate?pincode=&productId=`
- `back_in_stock_requests (user_id, variant_id)`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Zoom viewer, PIN code sheet (remembers last PIN), size chart sheet, similar rail. | Same; desktop hover zoom; sticky buy box shows delivery date. | Admin edits default size charts and PIN serviceability CSV. |

## Done when
- [ ] Delivery estimate shown for every serviceable PIN
- [ ] Size chart available for all apparel categories
- [ ] Back-in-stock notification sent within 5 min of restock
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- PIN data source (courier API vs static list)

## Depends on
- Phase 12; courier choice (Phase 16)
