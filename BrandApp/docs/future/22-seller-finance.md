# Phase 22: Seller payouts & finance

**Goal:** Pay sellers correctly and on time, with GST compliance.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Commission per category, platform fees, shipping fees
- Settlement cycles (e.g. T+7 after delivery and return window)
- Payout statements, GST invoices to sellers, TCS reporting
- Seller bank verification (penny drop) and KYC documents

## Data & API (backend)
- `commission_rules`, `ledger_entries` (double-entry), `payouts`
- Razorpay Route / X for payouts
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Seller earnings screen. | Seller statements (desktop). | Finance console: settlements, holds, reports. |

## Done when
- [ ] Ledger always balances (invariant tests)
- [ ] Every payout traceable to order lines
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Regulatory (TCS/GST) — accountant review

## Depends on
- Phases 15–17
