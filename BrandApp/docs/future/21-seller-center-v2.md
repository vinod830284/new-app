# Phase 21: Seller center v2

**Goal:** Let real brands manage hundreds of products efficiently.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Bulk catalog upload (CSV/XLSX template + image zip), validation report
- Variant-level price & MRP, SKU management, low-stock alerts
- Order SLA dashboard, packing slips, bulk 'mark packed'
- Sales analytics: views → bag → orders, top products, returns rate

## Data & API (backend)
- `import_jobs (seller_id, file, status, errors)`
- Async workers for imports
- `GET /v1/seller/analytics?range=`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Seller dashboard v2 (charts), low-stock list, quick stock edit. | Seller web gets bulk upload (desktop-first). | Seller catalog quality reports. |

## Done when
- [ ] 1,000-row import completes < 2 min with a clear error report
- [ ] Analytics numbers reconcile with orders
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Image quality and rights (moderation)

## Depends on
- Phase 27 (S3)
