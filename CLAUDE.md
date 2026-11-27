# BrandApp workspace

Four projects, one product (a clothing marketplace, buyer + seller):

| Folder | What | Run |
|---|---|---|
| `BrandApp/` | React Native CLI app (iOS/Android) + **all docs** + API contract | Metro on **8082** (`npx react-native start --port 8082`) |
| `backend/` | NestJS 11 + Prisma 7 + local PostgreSQL 16 | `npm run dev` → 3100 |
| `web/` | Customer website (buyer + seller), same screens and colours as the app | `npm run dev` → 5173 |
| `admin-web/` | Admin panel (seller approval) | `npm run dev` → 5174 |

**Start of every session: read `BrandApp/docs/PROJECT_CONTEXT.md`** (decisions, preferences, status, gotchas),
then `BrandApp/AGENTS.md` for the rules. Logins and ports: `LOCAL_CREDENTIALS.md` (dev only). Never touch port
8081 (another project) or the other databases on the local Postgres. Plan: `BrandApp/docs/ROADMAP.md` +
`BrandApp/docs/COMMERCE_ROADMAP.md`.

## Agents (`.claude/agents/`) — use them to save tokens
| Need | Agent | Model |
|---|---|---|
| "Where is X / how does Y work?" | `explorer` | haiku |
| Mobile screen / feature / repository | `mobile-builder` | sonnet |
| API endpoint / migration | `backend-builder` | sonnet |
| Customer website screen | `web-builder` | sonnet |
| Admin panel screen (+ admin endpoints) | `admin-builder` | sonnet |
| UI consistency review (mobile ↔ web ↔ admin) | `design-guardian` (read-only) | sonnet |
| Code review / security review | `code-reviewer` / `security-auditor` (read-only) | sonnet / inherit |
| Run checks, report only failures | `verifier` | haiku |
| Update docs after work | `doc-keeper` | haiku |

A feature that spans projects: contract first (`BrandApp/docs/api/openapi.yaml`), then `backend-builder`,
then `mobile-builder` and `web-builder` in parallel, then `design-guardian` + `verifier`, then `doc-keeper`.
