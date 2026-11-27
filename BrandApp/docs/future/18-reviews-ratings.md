# Phase 18: Ratings & reviews

**Goal:** Social proof from verified buyers.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Rate after delivery (one per order line); text + up to 5 photos; fit feedback (small / true / large)
- Review list with filters (with photos, by rating), helpful votes
- Moderation: profanity filter, admin approve/hide, seller reply
- Rating summary recomputed on the server (replaces the seeded numbers)

## Data & API (backend)
- `reviews (order_item_id unique, product_id, user_id, rating, title, body, fit, status)`
- `review_photos`, `review_votes`
- `GET /v1/products/:id/reviews`, `POST /v1/reviews`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Review prompt after delivery; reviews section on product page. | Same. | Moderation queue. |

## Done when
- [ ] Only verified buyers can review (test)
- [ ] Product rating = average of approved reviews
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Fake reviews; image moderation (S3 + scanning)

## Depends on
- Phase 16; S3 (Phase 27)
