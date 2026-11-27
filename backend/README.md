# BrandApp backend

NestJS 11 + Prisma 7 + PostgreSQL 16. Implements `../BrandApp/docs/api/openapi.yaml` (the contract the
mobile app is built against). Sibling projects: `../BrandApp` (React Native app), `../admin-web` (admin panel).

## Run locally (no Docker needed)
Uses the Homebrew PostgreSQL already running on `localhost:5432`, with its own role and databases
(`brandapp` / `brandapp_dev` / `brandapp_test`; other databases on that server are not touched).

```bash
cp .env.example .env          # local values only
npm install
npm run setup                 # generate client + migrate + seed demo data
npm run dev                   # http://localhost:3100  (health: /health)
```
First time on a new machine, create the role and databases:
```bash
psql -d postgres -c "CREATE ROLE brandapp LOGIN PASSWORD 'brandapp_local_dev' CREATEDB"
createdb -O brandapp brandapp_dev && createdb -O brandapp brandapp_test
```
Demo accounts (same as the app): +91 90000 00001 buyer, …02 approved seller (Indigo Threads), …03 pending
seller. In development the OTP is returned as `devCode` (`OTP_DEV_ECHO=true`; refused in production).
Admin web login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`.

Ports in use on this machine: 8081 (another project — never touch), 8082 (BrandApp Metro), 4000 (mock
config server). The API uses **3100**, admin web **5174**.

## Commands
| Command | What |
|---|---|
| `npm run dev` | API with reload |
| `npm test` | e2e tests (real HTTP + real Postgres `brandapp_test`, reset + seeded per suite) |
| `npm run lint` / `npm run typecheck` | ESLint (type-aware) / TypeScript |
| `npm run build && npm start` | production build (`dist/main.js`) |
| `npm run db:migrate -- --name <change>` | new migration after editing `prisma/schema.prisma` |
| `npm run db:seed` | (re)seed demo data (idempotent; refuses in production) |

## Layout
```
prisma/schema.prisma      tables (mirror the app's SQLite model); migrations/; seed-data.ts (same generator as the app)
src/main.ts               bootstrap (helmet, CORS, body limit); configure-app.ts shared with tests
src/config/env.ts         zod-validated environment (fails fast)
src/auth/                 OTP (HMAC-stored codes, per-phone lock), sessions (refresh rotation + reuse detection), guard, permissions
src/catalog/              public catalog (only active products of approved sellers), keyset cursors, facets
src/wishlist/ src/orders/ wishlist, cart, addresses, orders (idempotent, price_changed, compare-and-set stock)
src/seller/               seller tools (seller from the token; stock compare-and-set; ship own lines)
src/admin/                admin login + seller approval (audit log)
src/app-config/           GET /v1/app-config with ETag (serves ../BrandApp/config/app-config.json locally)
src/common/               ApiError {code}, error filter, validate(), money rules (same as the app)
test/*.e2e-spec.ts        behaviour tests per area
```

## Rules (also in `../BrandApp/.claude/agents/backend-builder.md`)
- Identity only from the access token (`@CurrentUser()`); never a user/seller id from the client. Other users' rows → 404.
- Server decides prices, stock, permissions. Money = integer paise. Times = UTC.
- Validate every input with zod (`validate()`); errors are `{ code }` with the contract's codes.
- Money/stock writes in one transaction; stock with conditional updates.
- New endpoint → add it to `openapi.yaml` (with `x-repository-method` if the app calls it) + an e2e test.

## Not done yet (see ../BrandApp/docs/phases/10-backend-build.md)
S3 photo uploads (`/v1/seller/uploads`), SMS provider, Razorpay, signed config, production admin auth (SSO/MFA),
deployment (AWS, see `../BrandApp/docs/backend/AWS_SETUP.md`).
