# Phase 16: Fulfilment & order tracking

**Goal:** Buyers always know where their order is; sellers ship on time.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Order line state machine: placed → packed → shipped → out for delivery → delivered (+ cancelled)
- Tracking timeline with timestamps; courier + AWB number; deep link to courier
- Seller SLA (pack within 48 h), auto-cancel of stale orders, buyer cancellation before shipping
- Courier integration (aggregator API) for labels and status webhooks
- Invoices (GST) as PDF per order

## Data & API (backend)
- `order_item_events (item_id, status, at, note)`
- `shipments (order_id, seller_id, courier, awb, label_url)`
- `POST /v1/orders/:id/cancel`, `GET /v1/orders/:id/tracking`, seller `POST /v1/seller/orders/:id/pack`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Tracking timeline on order detail; cancel button; invoice download. | Same. | SLA breach report; manual status override with audit. |

## Done when
- [ ] Every status change has an event row
- [ ] Cancel is refused after shipping (test)
- [ ] Invoices match order totals to the paisa
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Courier API reliability; GST invoice format (CA review)

## Depends on
- Phase 15
