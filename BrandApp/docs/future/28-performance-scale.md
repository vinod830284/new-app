# Phase 28: Performance & scale

**Goal:** Stay fast during sales.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Redis caching (catalog, facets, config), CDN for API GETs where safe
- Image sizes per device (CDN transforms), lazy loading, list virtualisation checks
- Load tests (k6) for sale traffic; DB indexes and query plans; queues for heavy work
- Mobile: startup time, bundle size, Hermes profiling; web: Core Web Vitals

## Data & API (backend)
- Read replicas; rate limits per user and IP
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Startup < 2 s on mid-range Android. | LCP < 2.5 s on 4G. | — |

## Done when
- [ ] Survives 10× normal traffic in load test with p95 < 500 ms
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Cache invalidation bugs

## Depends on
- Phase 27
