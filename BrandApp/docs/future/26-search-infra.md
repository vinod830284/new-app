# Phase 26: Search & discovery infrastructure

**Goal:** Search that understands Indian shoppers.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Dedicated search engine (OpenSearch/Meilisearch) fed by change events
- Synonyms (kurta/kurti), transliteration (Hinglish), typo tolerance, boosting rules
- Merchandising controls (pin/bury products), search analytics (zero-result queries)

## Data & API (backend)
- Indexer worker; `search_synonyms`; query logs
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Faster search + better results. | Same. | Synonym and boosting editor. |

## Done when
- [ ] Zero-result rate down 50% vs Phase 12 baseline
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Infra cost; index consistency

## Depends on
- Phases 12, 27
