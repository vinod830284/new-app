# Phase 30: Analytics & growth

**Goal:** Decide with data.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Event taxonomy across mobile/web/server (events.ts as the source)
- Funnels: home → product → bag → checkout → paid
- Experiments (A/B) via config flags with exposure logging
- Attribution for campaigns; retention cohorts; dashboards

## Data & API (backend)
- Warehouse (e.g. Postgres → BigQuery/Redshift later) + dbt models
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Consent-aware tracking (Phase 29). | Same. | Dashboards for ops and sellers. |

## Done when
- [ ] Funnel numbers reconcile with orders table within 1%
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Privacy; event drift between clients

## Depends on
- Phases 27, 29
