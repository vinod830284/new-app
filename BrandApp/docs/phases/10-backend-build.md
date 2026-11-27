# Phase 10: Backend build + cutover

**Status:** ✅ Done (2026-11-19). The app, customer web and admin web all run on the local API + PostgreSQL.

## 1. Goal
Build the real backend from the Phase 9 contract and run everything locally: PostgreSQL database, NestJS
API, admin web, and the mobile app talking to the API. Plus leaner AI agents (user request: fewer tokens).

**Done when:** the app runs against the local API with the same behaviour (Maestro green), the admin web
approves sellers, and backend + admin tests are green.

## 2. Layout (user decision: backend and web OUTSIDE the BrandApp folder)
```
application demo structure/
  BrandApp/     React Native app + docs + contract (docs/api/openapi.yaml)
  backend/      NestJS 11 + Prisma 7 + PostgreSQL 16 (local Homebrew Postgres, port 3100)
  web/          customer website, buyer + seller (Vite + React 19, port 5173)
  admin-web/    admin panel (Vite + React 19, port 5174)
  LOCAL_CREDENTIALS.md   all local logins/ports (dev only, chmod 600)
```

## 3. What was built
| Step | Deliverable | Where |
|---|---|---|
| 1 | Agents: `explorer`, `verifier`, `doc-keeper` (haiku), `backend-builder`, `web-builder` (sonnet), `feature-builder` → sonnet; routing table with models in CLAUDE.md | `.claude/agents/*`, `CLAUDE.md` |
| 2 | Database: role `brandapp`, `brandapp_dev` + `brandapp_test` on the local Postgres; Prisma schema mirroring the app's SQLite model; first migration; deterministic seed identical to the app's (same ids, titles, prices, stock) | `../backend/prisma/*` |
| 2 | API: every contract operation except photo uploads — auth (OTP with HMAC-stored codes, per-phone advisory lock, refresh rotation + reuse detection, immediate sign-out), catalog (visible-only, keyset cursors, facets), wishlist, cart, addresses, orders (idempotent, `price_changed`, compare-and-set stock, partial cart removal), seller (token seller only, stock CAS, ship own lines), admin (login, applications, decisions with audit log), app-config (ETag), health | `../backend/src/*` |
| 2 | Hardening: zod-validated env (OTP echo refused in production), helmet, CORS allow-list, per-IP throttling (tighter on sign-in), errors only as `{ code }` | `../backend/src/config`, `configure-app.ts`, `common/` |
| 3b | **Customer web (buyer + seller)**: sign-in, shop + filters, product, wishlist, bag, checkout (COD, idempotent), orders; seller dashboard, products, editor (photos, stock grid, CAS), received orders + ship. Backend: browser refresh token in an httpOnly cookie | `../web/src/*`, `../backend/src/auth/auth.controller.ts` |
| 3 | Admin web: sign-in, filter by status, approve / reject / suspend / reinstate with note; token in memory only; same glass look as the app | `../admin-web/src/*` |
| — | UI v3 (user feedback): monochrome grey/black theme + ambient (`config/app-config.json`), `useFrosted()` for rows/cards, frosted `ProductCard`, `ThemedSwitch`, B&W photos; admin web rebuilt on the same tokens (glass top bar, stat cards, frosted rows, floating segment capsule like the tab bar, photo sign-in) | `src/shared/theme/useFrosted.ts`, `src/shared/ui/ThemedSwitch.tsx`, `../admin-web/src/*` |
| 4 | **Mobile cutover**: `DATA_SOURCE=local|api` (env); HTTP repositories for auth, catalog, wishlist, cart/addresses/orders, seller (zod-validated responses, server `{code}` → the same AuthError/OrderError/SellerError the screens show); real token refresh in `authService`; HTTP client keeps the server error code; dev-only seller approve buttons hidden on the API (admin web approves) | `src/features/*/data/http*.ts`, `*/data/index.ts`, `core/network/httpClient.ts`, `core/errors/AppError.ts`, `features/auth/model/authService.ts` |
| 4 | E2E against the API: `npm run e2e` checks the API and resets the DEV database first (`../backend` `db:reseed`, refuses non-local/non-`_dev` databases); development-only OTP limits (`OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_PER_HOUR`; production refuses weaker values, tests force the production values) | `scripts/e2e-prepare.js`, `../backend/prisma/reseed.ts`, `../backend/src/config/env.ts` |
| — | Contract updates: `adminLogin`, idempotency-key pattern, `expectedStock` keyed by `size|colour` | `docs/api/openapi.yaml` |

## 4. Decisions
| Decision | Why |
|---|---|
| Local Homebrew Postgres (no Docker installed) with a dedicated role/databases | Zero install; other projects' databases untouched |
| Prisma 7 `prisma-client` generator, CJS, extension-less imports | Works with Nest's CommonJS build, ts-node (seed) and ts-jest |
| NestJS 11 (not 12) | 12 is days old; 11.2.8 is ≥ 2 weeks old and stable |
| Business rules ported 1:1 from the app's local repositories | The app already behaves like the server; tests prove the same rules |
| e2e tests over real HTTP + real Postgres (no mocks) | Transactions, locks and races (overselling) can only be proven against the real database |
| Admin auth from env for local only | Production: SSO + MFA + httpOnly cookie on a separate host |
| Node 20: vitest 4.1 / jsdom 27 in admin-web | vitest 5 / jsdom 30 need Node 22 |

## 5. Security review (self-review; run `security-auditor` before production)
Identity only from the JWT (HS256 pinned); sessions checked on every request (revocation is immediate);
refresh reuse revokes the family; OTP codes HMAC-peppered, constant-time compare, attempts counted inside the
locked transaction; per-phone limits under an advisory lock; admin and user tokens can't cross routes; other
users' rows → 404; images: https allow-list or JPEG/PNG data URIs with magic bytes; seed refuses production.
Open: S3 uploads + re-encoding, SMS provider + device attestation, signed config, secrets manager, admin SSO.

## 6. Verification
| Check | Result |
|---|---|
| `cd ../backend && npm run lint && npm run typecheck && npm test` | ✔ lint, ✔ types, ✔ 31/31 e2e (auth 10, catalog 6, orders 5, seller 6, admin 4) incl. an oversell race |
| `npm run build && node dist/main.js` | ✔ starts; `/health` ok; first product = the app's first product (Teal Rayon Ethnic Set ₹4,499) |
| `cd ../admin-web && npm run build && npm test` | ✔ build, ✔ 2/2 tests |
| `cd ../web && npm run build && npm test` | ✔ build, ✔ 15/15 tests (money parsing, single-flight refresh + retry, contract validation, sign-in flow) |
| Browser end-to-end (headless Chrome, real API + DB) | ✔ buyer: sign-in → shop → filters → product → bag → checkout (new address) → order placed → account → sign out; seller: sign-in → switch to selling → dashboard → products → editor → orders; session restored from the cookie on every reload; desktop layout |
| Backend after the cookie change | ✔ lint, ✔ types, ✔ 32/32 e2e (new: browser cookie refresh) |
| Live: admin web preview → proxy → API → Postgres | ✔ admin login + pending application listed; login page screenshot |
| Contract | ✔ Redocly lint clean; mobile contract test 5/5 |
| Mobile `npm run validate` (DATA_SOURCE=api code) | ✔ 429 tests, 62 suites, coverage gates (new `src/test/httpRepositories.test.ts`: error mapping, headers, query building, contract validation, every operation's path/method) |
| iOS Debug build with `DATA_SOURCE=api`, `API_BASE_URL=http://localhost:3100` | ✔ |
| **Maestro `npm run e2e` against the backend** | ✔ 6/6 (sign-in, wrong code, shopping + wishlist, new-number registration, seller mode + deep link, seller tools, checkout). Postgres afterwards: the order, the new user (Priya Sharma), the seller's new product and the wishlist row are in `brandapp_dev` |

## 7. Gaps (next phase)
- Photo uploads to S3 (presigned) + server re-encoding: the API accepts the app's data-URI photos meanwhile.
- SMS provider (Firebase Phone Auth or MSG91) + device attestation; Razorpay; signed config + pinning.
- Access-token refresh on a network error currently signs out (the HTTP layer treats a failed refresh as
  expired); make it retryable. App-config still comes from the mock server (port 4000), not `/v1/app-config`.
- Web text is English-only (not on i18n yet). Android emulator needs `adb reverse tcp:3100 tcp:3100`.
- Deployment (AWS Mumbai, `docs/backend/AWS_SETUP.md`), admin SSO/MFA, secrets manager.
