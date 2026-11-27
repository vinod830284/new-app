# BrandApp: guide for AI assistants and contributors

Clothing marketplace with **buyer + seller roles** (one account, role switcher, seller approval).
React Native **CLI** 0.88 (not Expo), TypeScript strict, mobile-first with dummy data in local
SQLite; the NestJS backend comes later. **Current phase and product decisions: `docs/ROADMAP.md`.**

New to the project? Start with `docs/DEVELOPER_GUIDE.md` (what everything is, why, how, what to learn).

## Read order (keeps context and tokens small)
0. **`docs/PROJECT_CONTEXT.md`**: decisions, preferences, status and gotchas from earlier sessions. Always first.
1. `docs/CODEMAP.md`: one line per source file. Find files here instead of searching the tree.
   For the history and reasoning of a phase, read `docs/phases/NN-*.md` instead of digging through code.
2. Open only the files you will change, plus **one** existing example of the same kind.
3. `docs/ARCHITECTURE.md` only when changing structure; `docs/adr/` only when revisiting a decision.

## Layers (ESLint-enforced)
`app → navigation → features → core → shared`
- Features import each other only via `@/features/<name>` (its `index.ts`), never internals.
- `core/` and `shared/` never import features/navigation/app.
- `screens/` and `components/` never import `api/` or `@/core/network/*`; they use hooks.
- Screens get navigation as **callbacks/props**; `navigation/routes.tsx` adapts params (validated with zod).

## Non-negotiables
- **Brand**: never hard-code name/ids/scheme/host/emails/colours. Use `brand` from `@/core/config/brand`.
- **Security first**: secrets/tokens only in `core/storage/secureStorage`; never in MMKV, stores, logs,
  analytics or crash reports. Validate all external input (API, deep links, push, storage) with zod.
- **Money**: integer minor units (paise) + ISO currency code. Never floats.
  **Dates**: store UTC ISO strings. **Display** money/dates/times/sizes/lengths only via `useFormatters()`
  (`Intl`/`toLocale*` are lint-banned elsewhere).
- **Text**: every user-facing string via `t('key')` from `core/i18n/locales/en.json` (lint bans hard-coded UI
  text). Shared UI components take text as props, never keys.
- **Local data**: SQL only in `features/<x>/data/` repositories (bound `?` params, zod-validated rows,
  access rules in the query). Schema changes = new append-only migration in `core/database/migrations/`.
- **Server data** via TanStack Query hooks with a per-feature key factory; never copied into stores.
- **API responses** validated by zod in the feature `api/` file and mapped to domain types.
- No `any`, no `console.*` (use `createLogger(scope)`), no inline styles (theme tokens), no floating
  promises (`runSafely(promise, 'name')`).
- Every screen handles loading, empty, error (with retry) and offline states, and is accessible
  (roles and labels).
- Analytics events only from `core/analytics/events.ts` (snake_case, no PII).
- Risky features get a remote flag or kill switch (`core/remoteConfig/remoteConfig.schema.ts`).

## Commands
| | |
|---|---|
| `npm run validate` | typecheck, lint, brand check, codemap check, tests + coverage gates |
| `npm run bundle:check` | production JS bundle (catches Babel/Metro problems Jest can't) |
| `npm run codemap` | regenerate `docs/CODEMAP.md` after adding/removing/renaming files |
| `npm run brand:apply` | sync iOS after editing `brand.config.json` |

## Definition of done
`npm run validate && npm run bundle:check` green; tests added for new logic and screen states;
`npm run codemap` run if files changed; `docs/ROADMAP.md` (and `docs/PRODUCTION_READINESS.md` if a
capability changed) updated. Finishing a roadmap phase also requires its `docs/phases/NN-<slug>.md` record. Report what was verified, with commands, and what was not.
