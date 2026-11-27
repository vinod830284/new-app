# Phase 17: Returns, exchanges & refunds

**Goal:** Make returns easy enough that people dare to buy clothes online.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Return/exchange window per category (e.g. 7 days after delivery)
- Reasons + photos; pickup scheduling; exchange for another size if in stock
- Refund to source (prepaid) or bank/UPI (COD) via Razorpay refunds
- Seller return inspection; disputes escalate to admin

## Data & API (backend)
- `return_requests (order_item_id, type, reason, photos, status)`
- `refunds (payment_id | upi, amount_minor, status)`
- `POST /v1/orders/items/:id/return`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Return/exchange flow from order detail; status timeline. | Same. | Return disputes queue; refund approvals; abuse flags. |

## Done when
- [ ] Refund issued within SLA after seller approval
- [ ] Exchange reserves stock atomically
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Return fraud; COD refunds need verified bank/UPI

## Depends on
- Phases 15–16
