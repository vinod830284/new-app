# Project context (read first in every new session)

The memory of our conversations: what was decided, why, how we work, and what to watch out for.
**AI assistants: read this before doing anything in a new chat/tab.** Then follow `AGENTS.md`
(read order, layers, non-negotiables). Update this file whenever a decision is made and at the end of
every phase (the `roadmap-phase` skill includes this step).

_Last updated: 2026-11-25 (end of Phase 12)._

## 1. The project in one paragraph
**BrandApp**: a clothing marketplace mobile app for the user's own brand (name is a placeholder, see
`brand.config.json`). One account per person with a **buyer/seller role switcher**; selling requires
admin **approval**. React Native **CLI** (never Expo), TypeScript strict, **mobile first** with dummy data
in an **encrypted local SQLite** database; the **NestJS backend comes later** (plan ready). The top
priority is **security**; the second is that the app is **config-driven** from one API response.

## 2. Who we are and how we work
- Two developers: **the user + Claude, both full-stack**. The user writes in short, informal English;
  answer in clear, simple English with concrete steps.
- The user wants: **a doc for every phase** (`docs/phases/`), the **developer guide** kept current
  (`docs/DEVELOPER_GUIDE.md`: what/why/how/what to learn), honest verification (real commands and
  results; nothing claimed that wasn't run).
- The user's senior rates codebases with a strict audit prompt (`docs/audit/SENIOR_AUDIT_PROMPT.md`);
  the goal is **9+/10**. A reusable blueprint prompt for future projects lives in
  `../RN_PROJECT_BLUEPRINT_PROMPT.md` (and the template app in `../AppBlueprint`).
- Workflow per phase: plan → data layer + tests → UI → navigator integration tests → `npm run validate`
  → native builds → Maestro on the simulator → screenshots → docs (phase record, ROADMAP, MASVS,
  developer guide, this file).

## 3. Product decisions (with dates)
| Date | Decision |
|---|---|
| 11-18 | RN **CLI**, not Expo. Brand name/ids in ONE file (`brand.config.json`). |
| 11-18 | English at launch (i18n ready), currency **INR**, money in **integer paise**, dates UTC. |
| 11-18 | User preferences (language, time zone, date/time format, size system, units) are dynamic and will come from the backend profile. |
| 11-18 | One account + role switcher; seller approval required. |
| 11-18 | Local data: encrypted SQLite (SQLCipher) with dummy data; repositories swap to the API later. |
| 11-18 | Security target: OWASP MASVS L1 + selected L2 (RASP, app lock, screen protection, encrypted DB). |
| 11-18 (5b) | **Phone + OTP** sign-in for everyone (email/password removed). An existing number always signs in to its account; a new number creates one after the code + name. Google/Apple built but hidden behind flags. |
| 11-18 (5b) | Premium **monochrome** UI (black/white/grey), custom `AppHeader`, animated splash, filter **drawer**. |
| 11-18 (5b) | **One app-config API response** (`config/app-config.json` = dummy response = offline default) drives theme, copy, tabs (+ permissions), filters, listing, splash, sign-in countries. Product data is NOT in it (own endpoints). |
| 11-18 (5b) | Tabs depend on **permissions sent by the server** with the user. |
| 11-18 (6) | Payment: **cash on delivery now; Razorpay** too in the first release (needs backend). Shipping ₹99 below ₹999, prices GST-inclusive (placeholders, confirm with the user). |
| 11-18 | Backend: **NestJS + PostgreSQL (Prisma) on AWS Mumbai**, Redis later, S3 + CDN for photos, AdminJS-style **web admin** for seller approval. Plan: `docs/backend/BACKEND_PLAN.md`; AWS steps: `docs/backend/AWS_SETUP.md`. |
| 11-19 | Backend **deferred**: finish the mobile app first (user's request). |
| 11-25 | **Web type is one step smaller than the app** (user: "font too big" on the website): body 14px, section titles 18px, banner title 21px phone / 30px desktop, product price 20px. On desktop with a mouse, chips/selects are 36px tall (13px text); touch screens keep 44px targets. The mobile app is unchanged. |
| 11-20 (11) | **Commerce v1 like big marketplaces (patterns only, mobile palette)**: MRP + % off, ratings, config-driven home (search, category strip, banners, rows) on mobile AND web; new tab bar (filled SVG icons, pill). Agents now live in the workspace root (`../.claude/agents`, `../CLAUDE.md`). Future phases 12–31 in `docs/future/`. |
| 11-25 (12) | **Listing & search v2**: typo hits stay listed in suggest, with "did you mean" shown alongside them (not hidden). Sort and filters are in the web URL; sort and filter options come from the app config. |
| 11-19 (10) | **Mobile dev build uses the backend** (`DATA_SOURCE=api` in `.env.development`; `local` still works without a backend). `npm run e2e` resets the DEV database first. |
| 11-19 (10) | **Web and admin use EXACTLY the mobile palette** (user: no extra colours; champagne tried and rejected). Tokens copied from `config/app-config.json` theme. Kept the new web structure (user: structure and flow are good): editorial home (hero, category tiles, New in), desktop top bar + side filters, product gallery/buy box/size guide/related, toasts, skeletons. |
| 11-19 (10) | **Customer web `../web` (port 5173): buyer + seller, same as mobile** (user). Same API and design; refresh token in an httpOnly cookie for browsers (`X-Client: web`). Admin stays a separate site. |
| 11-19 (10) | **UI v3, monochrome** (user: no colourful background): grey/black colour field (white + graphite glows), more see-through glass (`useFrosted`, rims), frosted product cards, black switches, black-and-white splash/sign-in photos. **Admin web uses the same design system as the app** (user: web must match mobile). |
| 11-19 (10) | **Backend and admin web live OUTSIDE BrandApp** (user): `../backend` (NestJS 11, Prisma 7, local Homebrew Postgres 16, port 3100) and `../admin-web` (Vite + React, port 5174). Local first; AWS later. |
| 11-19 (10) | Leaner agents: haiku for lookups/checks/docs, sonnet for builders (user asked for fewer tokens). |
| 11-19 (9) | **Glass UI v2** (user: first glass "not looking good"): new warm-stone/ink palette with config-driven ambient colours behind every screen, floating glass tab bar, glass header controls and cards. User allowed colour changes. |
| 11-19 (9) | Backend contract = `docs/api/openapi.yaml` (tested against the repository interfaces); online-first, no offline write queue (`docs/backend/SYNC_STRATEGY.md`). |
| 11-19 | **Apple Liquid Glass look across the app** (`GlassSurface`; frosted fallback on Android/older iOS) and **photos on splash + sign-in** (placeholders until brand photos). |

**Still open (ask the user when relevant):** production SMS provider (Firebase Phone Auth = no DLT
paperwork vs MSG91 = cheaper, needs DLT); domain name for the API; AWS account setup progress (steps
1–4 of `AWS_SETUP.md`); real shipping/tax rules; brand typeface; whether email stays removed; analytics consent default (DPDP); Sentry/PostHog accounts; brand photos.

## 4. Where we are
| Phase | Status | Record |
|---|---|---|
| 0 Foundation · 1 Encrypted storage · 2 Security hardening · 3 Preferences/i18n | ✅ | `docs/phases/00–03` |
| 4 Accounts & roles (later moved to phone OTP) | ✅ | `04-accounts-roles.md` |
| 5 Buyer shopping · 5b Premium UI + config-driven + phone OTP | ✅ | `05-…`, `05b-…` |
| 6 Cart & orders (COD) | ✅ | `06-cart-orders.md` |
| 7 Seller tools | ✅ | `07-seller-tools.md` |
| 8 Audit & polish (+ glass UI) | ✅ | `08-audit-polish.md` |
| 9 Backend hand-off (+ glass UI v2) | ✅ | `09-backend-handoff.md` |
| 10 Backend build + cutover (+ web, admin) | ✅ | `10-backend-build.md` |
| 11 Commerce experience v1 | ✅ | `11-commerce-v1.md` |
| 12 Listing & search v2 | ✅ | `12-listing-search-v2.md` |
| **13–31** | ideas, user reviews them | `docs/future/` |
Numbers at the end of Phase 9: 422 tests (61 suites), Maestro 6/6 on iOS, iOS build green.

## 5. Environment facts (things that bit us)
- **Metro for BrandApp runs on port 8082** (`npx react-native start --port 8082`). Port **8081 belongs to
  the user's other project (CommandHubSolutions): never touch it.**
- The **iPhone 17 Pro simulator is shared** with the user's other app. If it shows another app, the user
  is using it: stop driving it and say so.
- react-native-config reads the machine-wide **`/tmp/envfile`**, which the other project's Xcode scheme
  rewrites; BrandApp's scheme pre-action + `scripts/ios-env.sh` guard fix this (TROUBLESHOOTING.md).
- Mock config server: `npm run mock:config` (port 4000) serves `config/app-config.json`. **Restart it if
  the file moves/changes structure**; a failing config fetch makes the dev LogBox toast cover buttons.
- Dev builds show the OTP on screen. Demo numbers: **90000 00001** buyer, **…02** approved seller
  ("Indigo Threads"), **…03** pending seller.
- Local Android release builds: `npm run android:release:local` (Sentry upload needs CI credentials).
- Tests: run Jest as `node node_modules/.bin/jest` (wrapping `npx` in timeouts leaves Jest running).
- Maestro on iOS: no `hideKeyboard` (backgrounds the app), no `back`, submit with `pressKey: Enter`,
  type through forms with Next/Return chaining, swipe mid-screen, match grouped accessibility labels with
  regex, wait for elements before copying. Full list: `docs/TROUBLESHOOTING.md`.
- Native changes need `cd ios && bundle exec pod install` + rebuild; JS-only changes reload from Metro.
- Full-screen photos: use `PhotoBackdrop` (an absolutely-filled `<Image>` in a centring container rendered
  zoomed on iOS). Status bar colour works only because `UIViewControllerBasedStatusBarAppearance` is false.
- **All local logins/passwords/ports**: `../LOCAL_CREDENTIALS.md` (outside every project, chmod 600, dev values only).
- **Local stack**: Postgres on 5432 (role `brandapp`, dbs `brandapp_dev`/`brandapp_test`; the user's other dbs `future`, `uniquevastra` live there too: never touch). API `cd ../backend && npm run dev` (3100); customer web `cd ../web && npm run dev` (5173); admin `cd ../admin-web && npm run dev` (5174). Browser end-to-end check: headless Chrome over CDP with `node --experimental-websocket` (Node 20). Backend tests use `brandapp_test`.
- Node is 20.20: tools needing Node 22 (vitest 5, jsdom 30) don't run; pin older majors.
- **Mobile ↔ backend**: dev build reads `DATA_SOURCE` + `API_BASE_URL` at BUILD time (react-native-config): change `.env.development` → rebuild iOS/Android. The API must run (`cd ../backend && npm run dev`) or sign-in fails. Android emulator: `adb reverse tcp:3100 tcp:3100`.
- Tab-root screens scroll UNDER the floating tab bar: add `useFloatingBarInset()` to list bottom padding.
- `react-native-svg` (ambient background) is native: a JS reload on an old binary shows red boxes, rebuild.
- Liquid Glass only renders on iOS 26+; Jest mocks it (`src/test/mocks/liquidGlass.js`) so tests use the
  frosted fallback.
- **Maestro needs BOTH Metro on 8082 AND the mock config server on 4000** (`cd BrandApp && npm run mock:config`;
  the dev build reads `CONFIG_API_URL=http://localhost:4000`). Without it the config fetch fails and the dev
  LogBox toast swallows the first tap on bottom buttons (seen as 4 "random" Maestro failures).
- `prisma migrate dev` hangs on the generated column `discount_bps`: use `migrate deploy` (as `npm run setup` does).
- The dev DB is `brandapp_dev` (not `brandapp`).
- **Open issue**: with the Prisma adapter, timestamptz values read in JS can shift when the DB session timezone
  is not UTC (this server is IST). Product `newest` cursors are now built in SQL as UTC text, so they are safe;
  other JS-side `createdAt` values have not been checked.

## 6. Architecture in 10 lines
`app → navigation → features → core → shared` (ESLint-enforced). Features talk via `index.ts`.
Repositories are the backend contract (local SQLite now; `docs/api/*` describes the real API). Server-side
rules (pricing, permissions, stock, OTP) live in the local repositories so the app already behaves like
it will with the backend. Screens are navigation-agnostic (callbacks from `navigation/routes.tsx`).
Config (`useAppConfig`) and translations (`t()`, API overrides) drive UI; `useFormatters()` for money/dates.
Security: SQLCipher DB, Keychain/Keystore, app lock sealing the session, freeRASP, capture protection
(Android), checkout gated on integrity checks. Details: `docs/ARCHITECTURE.md`, `docs/DEVELOPER_GUIDE.md`.

## 7. Session log (short)
- **11-18**: audit prompt → AppBlueprint + blueprint prompt; BrandApp phases 0–7 planned; phases 0–4.
- **11-18**: Phase 4 audit (PASS WITH RISKS) fixed; Phase 5; pure-JS scrypt too slow on Hermes → native
  quick-crypto; iOS capture blocking crashed accessibility → Android-only; Phase 5b redesign.
- **11-18**: Phase 6 checkout (idempotent, transactional); backend plan + AWS/SMS answers.
- **11-19**: Phase 7 seller tools (image picker added); this context file created; Phase 8 started.
- **11-19**: Phase 8: audit 8.0/10 → fixes; security review; iOS recording cover; a11y tests; Liquid Glass
  UI + splash/sign-in photos. (`/citywide-css` skill is for another project's web CSS; not for this app.)
- **11-19**: Phase 9: glass UI v2 (ambient colours, floating tab bar, glass header/cards, new palette);
  OpenAPI contract + contract test; sync/cutover plan. A subagent launch was blocked by the auto-mode
  classifier, so Phase 9 was done in the main session.
- **11-19**: Phase 10 started: agents reworked; backend (31 e2e tests) + admin web (2 tests) built and run
  locally; user moved them outside BrandApp mid-way. Next: mobile `DATA_SOURCE=api` cutover.
- **11-19**: Phase 10 done: customer web (buyer + seller, mobile palette, desktop layout, filter toggle),
  mobile cutover to the API (HTTP repositories, token refresh), Maestro 6/6 against the backend.
- **11-20**: Phase 11: commerce v1 (data, mobile, web), workspace agents, 20 future phase files. Disk filled up
  once (ENOSPC) mid-session: the scratchpad iOS build folder is large — ask before deleting anything.
- **11-25**: Phase 12: listing & search v2 (contract first, search_v2 migration, suggest, recently viewed, sorts and
  facets on backend, mobile Search screen, web combobox and URL state). Benchmark p95 130 ms at 50k products;
  Maestro 7/7. Open: the 150 ms typing-to-suggestion check end to end in the app is not verified.
