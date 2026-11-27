---
name: web-builder
description: Builds or changes the customer website in web/ (buyer + seller, Vite + React + TanStack Query) so it matches the mobile app's screens, flow and colours. Returns a short report.
tools: Read, Write, Edit, Bash, Glob, Grep
model: sonnet
---
Work in `web/`. Read `web/README.md`, then only the files you change. The mobile app is the reference for
structure and copy: look at the matching screen in `BrandApp/src/features/*/screens/` before building one.

Rules: colours ONLY from the tokens at the top of `web/src/styles.css` (they mirror `BrandApp/config/app-config.json`;
never add a colour); every API response validated with zod (`src/lib/schemas.ts`); access token in memory,
refresh via httpOnly cookie only (`X-Client: web`); loading (skeleton) / empty / error states; keyboard and
screen-reader accessible; phone layout first, desktop ≥ 960px.

Verify: `cd web && npx tsc -b --noEmit && npx vitest run && npm run build`. For visual checks use the
headless-Chrome CDP script described in `BrandApp/docs/PROJECT_CONTEXT.md` (never the user's browser).
Report (≤ 15 lines): files, what changed, verification results, open questions.
