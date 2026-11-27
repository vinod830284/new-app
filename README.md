# new-app

A clothing marketplace (buyer + seller) in four projects:

| Folder | What |
|---|---|
| `BrandApp/` | React Native app (iOS/Android), all docs, and the API contract (`docs/api/openapi.yaml`) |
| `backend/` | NestJS + Prisma + PostgreSQL API |
| `web/` | Customer website (buyer + seller) |
| `admin-web/` | Admin panel |
| `AppBlueprint/` | React Native starter template the app was built from |

Start with `CLAUDE.md` and `BrandApp/docs/PROJECT_CONTEXT.md`. Each project's README covers setup.
Local secrets are not in the repo: copy `backend/.env.example` to `backend/.env`.
