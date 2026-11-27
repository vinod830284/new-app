# Phase 15: Payments (Razorpay)

**Goal:** Accept UPI, cards, net banking and wallets safely, alongside COD.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Razorpay checkout (native SDK on mobile, Checkout.js on web)
- Server creates Razorpay orders; verifies signatures; webhooks are the source of truth
- Payment states: created → authorized → captured → refunded; retries; abandoned payment cleanup
- COD limits (max order value, PIN-based), COD → prepaid nudges
- Refunds API (used by Phase 17)

## Data & API (backend)
- `payments (order_id, provider, provider_order_id, status, amount_minor, method)`
- `payment_events` (webhook log, idempotent by event id)
- `POST /v1/orders/:id/pay`, `POST /v1/webhooks/razorpay` (signature-verified, no JWT)
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Payment method picker; Razorpay SDK; pending/failed states; retry payment. | Same with Checkout.js; CSP updated for Razorpay domains. | Payments list, refund action (with reason), reconciliation report. |

## Done when
- [ ] No order marked paid without a verified webhook
- [ ] Duplicate webhooks don't double-capture (test)
- [ ] Refund round-trip tested in Razorpay test mode
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- PCI scope stays with Razorpay (never touch card data)
- Webhook downtime → reconciliation job

## Depends on
- Phase 14; Razorpay account (user)
