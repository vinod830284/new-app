# Phase 25: Promotions & loyalty

**Goal:** Grow repeat purchases without breaking margins.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Coupons (flat/%; min order; category/seller scope; per-user limits; validity)
- Bank/UPI offers display; automatic best-offer suggestion
- Referral program; store credits/wallet; first-order offer

## Data & API (backend)
- `coupons`, `coupon_redemptions`, `wallet_ledger`
- Server-side pricing pipeline (coupon never trusted from client)
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Apply coupon sheet; wallet balance at checkout. | Same. | Coupon builder with budget caps. |

## Done when
- [ ] Coupon abuse tests (concurrency, limits)
- [ ] Totals stay identical across clients
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Fraud/abuse; accounting of discounts (who pays: platform vs seller)

## Depends on
- Phases 14–15
