# Phase 19: Notifications

**Goal:** Tell people what matters, on the channel they chose.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Push (FCM/APNs): order updates, back in stock, price drops on wishlist
- SMS for critical order events; email receipts and invoices
- In-app inbox; per-type preferences; quiet hours
- Deep links from every notification (routing exists: notificationRouting.ts)

## Data & API (backend)
- `devices (user_id, platform, token)`
- `notification_prefs`, `notifications (user_id, type, payload, read_at)`
- Queue (BullMQ/SQS) + workers; templates per channel
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Permission prompt at the right moment; inbox screen; settings toggles. | Web push (optional) + inbox. | Broadcast composer (marketing) with audience filters. |

## Done when
- [ ] Every transactional event sends exactly one notification per channel (idempotent jobs)
- [ ] Opt-out respected (test)
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- DLT registration for SMS in India
- Notification fatigue

## Depends on
- Phase 16; Firebase/APNs credentials
