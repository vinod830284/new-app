# Phase 24: CMS & merchandising

**Goal:** Marketing changes the home and campaigns without a release.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Home builder: banners, category strips, product rows (rules or hand-picked), scheduling
- Collections/landing pages (e.g. 'Festive edit') with their own URL/deep link
- Preview before publish; per-segment content later

## Data & API (backend)
- `cms_pages`, `cms_blocks` (versioned, scheduled)
- Served through the app-config `home` section + `GET /v1/pages/:slug`
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Renders any page from blocks (same renderer as home). | Same. | Visual editor with preview. |

## Done when
- [ ] A campaign goes live on schedule on mobile and web with no deploy
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Bad content breaking clients → schema validation + preview

## Depends on
- Phase 11 (config-driven home)
