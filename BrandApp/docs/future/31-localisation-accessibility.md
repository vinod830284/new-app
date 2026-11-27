# Phase 31: Localisation & accessibility

**Goal:** Reach Bharat, not only metros.

**Status:** idea (not started). Review, reorder or cut freely.

## Features
- Hindi + 2 regional languages for app and web (i18n is ready on mobile; add to web)
- Localised numbers/dates (already preference-driven), vernacular search (Phase 26)
- Accessibility audit with real screen-reader users; large-text layouts; reduced motion everywhere
- Low-bandwidth mode: lighter images, offline-friendly browsing of recently viewed

## Data & API (backend)
- Translation workflow (keys in repo + translation service)
- API returns localised CMS content
- Contract first: add operations to `docs/api/openapi.yaml` (+ `x-repository-method`).

## Clients
| Mobile (BrandApp) | Web (customer) | Admin web |
|---|---|---|
| Language picker (exists) + new languages. | i18n added to the website. | Content in multiple languages. |

## Done when
- [ ] All screens pass the a11y scanner + manual VoiceOver/TalkBack run
- [ ] No hard-coded strings on web (lint)
- [ ] Backend e2e, web and mobile tests green; Maestro flows updated; docs + PROJECT_CONTEXT updated

## Risks / open questions
- Translation quality; layout breakage with longer text

## Depends on
- Phase 24
