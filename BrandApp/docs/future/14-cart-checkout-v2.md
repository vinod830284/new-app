# Phase 14: Cart & checkout v2

**Goal:** Fewer drop-offs between bag and order.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Price breakdown: MRP total, discount, coupon, delivery, **you save ₹X**
- Save for later / move to wishlist from bag; bag synced across devices (already server-side)
- Address book improvements: PIN auto-fill city/state, landmark, address type (home/work)
- Order review step; edit quantities inline; stock re-check before payment
- Guest browsing → sign-in at checkout (keep the bag)

## Data & API (backend)
- `saved_for_later (user_id, variant_id)`
- Totals include `mrpTotalMinor`, `discountMinor`, `couponMinor` (server-computed)
- `GET /v1/pincodes/:pin` (city/state)
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| New bag layout with savings, saved-for-later list, PIN auto-fill. | Same; two-column checkout on desktop. | — |

## Done when
- [ ] Totals identical on mobile, web and server (shared test vectors)
- [ ] Checkout completion rate tracked (Phase 30)
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Guest-cart merge rules (see docs/backend/SYNC_STRATEGY.md §5)

## Depends on
- Phase 11
