# Developer Guide: understanding BrandApp end to end

This guide explains **what is in the app, why each piece exists, how it works, where it lives, and what to
learn** to work on it confidently. It's written for a developer joining or building the project.

> Kept current: every roadmap phase updates this guide (see the `roadmap-phase` skill).
> Covers Phases 0–9 (recipes); concept sections focus on Phases 0–3. For the history and reasoning of each phase, see `docs/phases/`.

---

## Contents
1. [How to read this guide](#1-how-to-read-this-guide)
2. [The app on one page](#2-the-app-on-one-page)
3. [Project tour: where everything lives](#3-project-tour-where-everything-lives)
4. [What happens when the app starts](#4-what-happens-when-the-app-starts)
5. [Concepts, one by one](#5-concepts-one-by-one)
6. [Learning path](#6-learning-path)
7. [Recipes for common tasks](#7-recipes-for-common-tasks)
8. [Glossary](#8-glossary)

---

## 1. How to read this guide
- **New to the codebase?** Read sections 2–4 first (about 30 minutes), then section 6's learning path.
- **Need to change something specific?** Jump to the concept in section 5, or the recipe in section 7.
- Every concept in section 5 has the same parts: **What** · **Why we use it** · **How it works here** ·
  **Where** · **Learn**. The *Learn* lists are what to study, in order, with a small exercise.

To find a file quickly, use `docs/CODEMAP.md`: one line per source file.

---

## 2. The app on one page
A clothing marketplace for one brand with **buyer and seller roles** (one account, a role switcher, sellers
need approval). It's built **mobile-first**: data is dummy data in an encrypted on-device database; a
**NestJS backend** comes later and plugs in behind the same interfaces.

| Concern | Technology | One-line reason |
|---|---|---|
| App framework | React Native 0.88 CLI (New Architecture, Hermes) | Native projects we fully own; no hosted build service |
| Language | TypeScript (strict) | Catch mistakes at compile time |
| Navigation | React Navigation 7 | Standard, typed, deep-link aware |
| Server/async data | TanStack Query | Caching, retries, loading/error states for free |
| App state | Zustand | Tiny global stores without boilerplate |
| Validation | Zod | One schema = runtime check + TypeScript type |
| Local database | op-sqlite + **SQLCipher** | Fast SQLite, whole file AES-256 encrypted |
| Secrets | Keychain (iOS) / Keystore (Android) | Hardware-backed key storage |
| Fast key-value | MMKV | Synchronous, fast, non-sensitive settings |
| Runtime security | freeRASP | Root/jailbreak/hook/tamper detection |
| Translations | i18next + react-i18next | Industry standard, typed keys |
| Device locale | react-native-localize | Language, region, time zone, 12/24 h |
| Crash reporting | Sentry | JS + native crashes, release tracking |
| Analytics | PostHog | Product analytics behind our own facade |
| Config | react-native-config + `brand.config.json` | Per-environment values; one-file rebranding |
| Tests | Jest, React Native Testing Library, sql.js, Maestro | Unit → component → real SQL → end-to-end |

**The big rule:** code flows in one direction, `app → navigation → features → core → shared`, and
ESLint enforces it. Section 3 explains why.

---

## 3. Project tour: where everything lives
```
BrandApp/
├─ index.js                 entry: polyfills → bootstrap() → registers <App>
├─ brand.config.json        THE brand (name, ids, scheme, host, emails, store links)
├─ config/app-config.json   THE app-config API response: theme, copy, tabs, filters, listing (dummy + offline default)
├─ .env.<environment>       public per-environment config (API URLs, keys that are public by design)
├─ src/
│  ├─ app/                  composition root: bootstrap, gates (security, update, database, lock), providers
│  ├─ navigation/           navigators, typed routes, deep links, route adapters, screen tracking
│  ├─ features/             one folder per product area (vertical slices)
│  │   ├─ auth/  home/  settings/  catalog/
│  │   │    api/ model/ data/ hooks/ components/ screens/ index.ts (public API)
│  ├─ core/                 app-wide infrastructure, no feature knowledge
│  │   config/ network/ query/ database/ storage/ security/ monitoring/ analytics/
│  │   errors/ remoteConfig/ appUpdate/ preferences/ format/ i18n/
│  ├─ shared/               design system: theme tokens, UI primitives, generic hooks/utils
│  └─ test/                 test helpers (render with providers, fake fetch, sql.js database)
├─ android/ ios/            native projects (committed and owned)
├─ scripts/                 brand apply/check, env checks, codemap, version sync, iOS env guard
├─ mock-server/             local app-config backend (force update, flags, kill switches)
├─ e2e/maestro/             end-to-end flows
└─ docs/                    roadmap, phases, architecture, security (MASVS), troubleshooting, this guide
```

### Why layers, and why one direction?
- `shared` knows nothing about the app, so UI primitives are reusable and trivial to test.
- `core` is infrastructure (network, database, security). It must never import a feature; otherwise every
  feature becomes coupled to every other.
- `features` are independent slices. They talk to each other **only** through `index.ts` (their public API).
- `navigation` connects features to screens; `app` wires everything at startup.

ESLint (`.eslintrc.js`) turns these rules into errors, so they can't erode silently. Try it: import
`@/features/auth/model/authService` from another feature and run `npm run lint`.

### Where do I put…?
| Thing | Place |
|---|---|
| A new product area (wishlist, orders) | `src/features/<name>/` with `index.ts` |
| A screen | `features/<x>/screens/`; the route adapter goes in `navigation/routes.tsx` |
| Business rules (pure functions) | `features/<x>/model/` |
| SQL / API calls | `features/<x>/data/` (SQLite) or `features/<x>/api/` (HTTP) |
| A reusable button/input | `src/shared/ui/` (no app text inside; callers pass translated strings) |
| A translation | `src/core/i18n/locales/en.json` |
| Anything that formats dates, prices, sizes | Don't. Use `useFormatters()` |

---

## 4. What happens when the app starts
Follow this once in the code; it ties everything together.

1. **`index.js`** imports the secure random polyfill first (needed for keys), then calls `bootstrap()` and registers `App`.
2. **`src/app/bootstrap.ts`** runs once, before any UI:
   1. loads translations (`core/i18n/i18n.ts`);
   2. starts crash reporting (`crashReporter.init`), so anything after this is captured;
   3. installs global error handlers;
   4. starts runtime integrity checks (freeRASP);
   5. starts analytics if the user consented;
   6. starts network/focus monitoring for TanStack Query;
   7. registers the auth handlers and restores the session.
3. **`src/app/App.tsx`** renders providers and **gates**, outermost first:
   - `ErrorBoundary`: a crash anywhere shows a recoverable screen and is reported.
   - `SecurityGate`: a compromised device sees "This device isn't secure".
   - `AppUpdateGate`: the app is blocked below the backend's minimum version (force update).
   - `DatabaseGate`: opens the **encrypted database** (key from Keychain), migrates, seeds dummy data, and decides whether the app lock starts locked.
   - `AppLockGate`: lock screen / privacy cover over the app when needed.
   - `RootNavigator`: Login (signed out) or the main tabs (signed in).

---

## 5. Concepts, one by one

### 5.1 React Native CLI, New Architecture and Hermes
- **What:** React Native renders native iOS/Android views from React components. "CLI" means we own
  `ios/` and `android/` directly (no Expo). The **New Architecture** connects JS and native code directly
  (JSI/TurboModules/Fabric). **Hermes** is the JS engine, optimised for mobile.
- **Why:** full control of native config (flavors, schemes, build phases, security SDKs).
- **How here:** native changes live in `android/app/build.gradle`, `AndroidManifest.xml`, `MainActivity.kt`,
  `ios/BrandApp/SceneDelegate.swift`, `Info.plist`, `Podfile`, `project.pbxproj`.
- **Gotcha:** Hermes' `Intl` is not identical to Node's (tests run in Node), so formatting is also checked on
  a simulator. Jest passing doesn't prove the app bundles: run `npm run bundle:check`.
- **Learn:** React Native core components; the Metro bundler; what a native module is; CocoaPods and Gradle
  basics; reading a native build error. *Exercise:* change `APP_LOCK_POLICY.idleTimeoutMs` and watch Fast
  Refresh (JS only); then change `MainActivity.kt` and notice you must rebuild.

### 5.2 TypeScript (strict)
- **What/why:** types catch bugs before runtime. We use `strict` + `noUncheckedIndexedAccess` (array/object
  lookups may be `undefined`) and ban `any`.
- **How here:** domain types in `features/<x>/model/types.ts`; `z.infer<typeof schema>` derives types from
  Zod schemas; translation keys are typed (`core/i18n/i18next.d.ts`), so `t('wrong.key')` doesn't compile.
- **Learn:** union types, discriminated unions (`UpdateDecision`), generics (`ChoiceChips<T>`), `as const`,
  `satisfies`, type narrowing. *Exercise:* add a value to `DATE_FORMATS` and follow the compile errors.

### 5.3 React patterns we rely on
- Hooks (`useState`, `useMemo`, `useCallback`, `useEffect` with cleanup). Effects only sync with *external*
  systems (AppState, timers, subscriptions); derived data is computed, not stored.
- `memo` only where measured (list rows), with stable callbacks.
- React 19: `ref` is a normal prop (see `TextField`).
- **Learn:** "You might not need an effect" (react.dev); rules of hooks; keys in lists.

### 5.4 Navigation (React Navigation 7)
- **What/why:** stacks and tabs with typed params and deep links.
- **How here:** `navigation/types.ts` lists every route. `routes.tsx` holds **route adapters**: screens never
  import navigation; they receive callbacks/props, which keeps them testable. Auth gating renders *different
  screen sets* (`RootNavigator`). Deep links (`linking.ts`) are **allow-listed** to our scheme and host.
  Screen views are tracked once, centrally (`useNavigationTelemetry.ts`).
- **Learn:** stack vs tab navigators; `NavigatorScreenParams`; linking config; why conditional screens beat
  redirects for auth. *Exercise:* open `dummybrand-dev://settings` with `xcrun simctl openurl booted …`.

### 5.5 State: TanStack Query, Zustand, MMKV
| Kind of state | Tool | Example |
|---|---|---|
| Async data (server or local DB) | **TanStack Query** | catalog products, remote config |
| Small global app state | **Zustand** | session status, app-lock status |
| Persisted non-sensitive settings | Zustand `persist` on **MMKV** | regional preferences, analytics consent |
| Secrets | Keychain/Keystore only | tokens, database key, app-lock secret |
| Screen-local UI state | `useState` | form fields |
- **Why:** TanStack Query gives caching, retries, deduplication, loading/error states and refetch-on-focus.
  Zustand stores stay tiny and readable. MMKV is synchronous, so persisted state is ready on the first render.
- **How here:** `core/query/queryClient.ts` sets the retry policy and central error logging. Query-key
  factories live per feature (`catalogKeys`). Stores expose narrow selector hooks.
- **Learn:** query keys and invalidation; `useInfiniteQuery`; Zustand selectors; why server data must not be
  copied into stores. *Exercise:* read `useProductList` and explain each option.

### 5.6 Validation with Zod
- **What/why:** one schema both checks data at runtime and produces the TypeScript type.
- **How here:** at **every boundary**: env (`env.ts`), API responses (`api/*`), database rows
  (`sqliteCatalogRepository.ts`), deep-link params, push payloads, remote config, stored preferences.
  Untrusted data never flows in unchecked.
- **Learn:** `safeParse` vs `parse`, `.default()`, `.refine/.superRefine`, `z.infer`.

### 5.7 Networking and errors
- **How here:** `core/network/httpClient.ts` adds a timeout and cancellation, the auth header, and a
  **single-flight token refresh** (many 401s → one refresh), validates every response with Zod, and maps every
  failure to a typed `AppError` (`network | timeout | unauthorized | validation | contract | …`).
  `core/query/queryClient.ts` retries only transient errors. `classifyFailure` decides what is reported to
  Sentry: expected failures like a wrong OTP are not crashes.
- **Learn:** HTTP status classes; AbortController; why retries live in one place; exponential backoff.

### 5.8 Local data: encrypted SQLite
- **What:** an on-device SQLite database encrypted with **SQLCipher** (AES-256). The 256-bit key is random and
  stored in Keychain/Keystore.
- **How here:** `core/database/` holds the driver (fails closed: never opens an unencrypted DB, rejects
  malformed keys), forward-only **migrations** (`PRAGMA user_version`, one transaction each) and narrow
  recovery (rebuild only if the key was truly lost). Features access data through **repository interfaces**
  (`CatalogRepository`); SQL lives in `data/` with bound parameters, Zod-validated rows, and access rules
  *in the query* (buyers see only active products of approved sellers).
- **Why repositories:** when NestJS arrives, `data/index.ts` switches to an API implementation and screens
  don't change.
- **Learn:** SQL basics (JOIN, indexes, transactions), keyset pagination, SQL injection and bound parameters.
  *Exercise:* write migration `0002` adding a `wishlist` table, with a test using `createTestDatabase()`.

### 5.9 Secure storage
- **Keychain (iOS) / Keystore (Android)** via `react-native-keychain`: session tokens, the DB key, and the
  app-lock secret, all `THIS_DEVICE_ONLY` (never in backups).
- **Install guard** (`core/storage/installGuard.ts`): iOS keeps Keychain items after uninstall, so on a fresh
  install we clear them (no "ghost" sessions).
- **MMKV** is *not* secure storage: only non-sensitive data goes there.

### 5.10 Security hardening (`core/security`)
- **Runtime integrity (freeRASP):** detects root/jailbreak, hooking (Frida), tampering, debuggers, emulators
  and more. `threatPolicy.ts` decides **block** vs **report**. Blocking shows a generic screen that doesn't
  reveal which check fired. A remote kill switch exists, but only a *fresh* network config can relax it.
- **App lock:** after 5 min idle / 30 s in the background (or if the clock is set back), unlock with Face ID,
  fingerprint or passcode. Unlock means the OS releases a Keychain secret; it isn't a boolean prompt.
- **Privacy:** app-switcher snapshots are covered (iOS native cover, Android flags); screenshots are blocked on
  sensitive screens (`useScreenCaptureProtection()`).
- **Reference:** `docs/security/MASVS.md` (OWASP checklist with evidence), `docs/phases/02-security-hardening.md`.
- **Learn:** OWASP MASVS categories; threat modelling ("what can an attacker with a rooted phone do?").

### 5.11 Configuration, environments and branding
- **Environments:** development, qa, staging, production. Each has a `.env.<env>` (public values only),
  Android **product flavors**, and iOS build configurations.
- **react-native-config** compiles env values into the binary. On iOS it prefers a *machine-wide*
  `/tmp/envfile`; our scheme pre-action and verify build phase (`scripts/ios-env.sh`) guard against other
  projects' values leaking in (see `docs/TROUBLESHOOTING.md`).
- **Brand:** one file, `brand.config.json`. Android reads it in Gradle; iOS is synced by
  `npm run brand:apply`; `npm run brand:check` (CI) forbids hard-coding it anywhere.
- **Release gate:** `scripts/check-release-env.js` blocks releases missing Sentry/analytics/RASP values,
  using HTTP, or trusting the public debug signing key.

### 5.12 Preferences, translations and formatting (Phase 3)
- **Preferences** (`core/preferences/`): language, region, currency, time zone, date format, 12/24 h, first
  day of week, size system, units. First-launch defaults come from the device (react-native-localize).
  Stored data is validated when loaded, field by field, so corrupt data resets only that field. Later the
  backend profile will supply the same shape.
- **Translations** (`core/i18n/`): every user-facing string is in `locales/en.json`, with **typed keys**.
  Lint fails on hard-coded text in UI. Non-React code uses `t` from `core/i18n/i18n`; validation returns
  *keys*, and screens translate them.
- **Formatting** (`core/format/`): `useFormatters()` is the only way to show money, dates, times, numbers,
  sizes and lengths. Lint bans `Intl` / `toLocaleString` elsewhere.
- **Storage conventions that make this work:**
  - **Money** = integer minor units + currency: `{ amountMinor: 12345650, currency: 'INR' }` → `₹1,23,456.50`. Never floats.
  - **Instants** = ISO-8601 **UTC** strings, converted to the user's time zone only for display (the *day* can change).
  - **Sizes** = one canonical (Indian) code, shown in the user's size system via size charts.
  - **Lengths** = centimetres, shown as cm or inches.
- **Learn:** `Intl.NumberFormat` / `DateTimeFormat`; IANA time zones; why UTC storage; i18next interpolation.
  *Exercise:* add Hindi: create `locales/hi.json`, add `'hi'` to `SUPPORTED_LANGUAGES` and `resources`.

### 5.12a Accounts, sessions and roles (Phases 4–5b)
- **Phone + OTP for everyone** (`features/auth/screens/LoginScreen.tsx`): number → code → (new numbers
  only) name. An existing number always signs in to its account: there is no "sign up" and no duplicate
  accounts (UNIQUE phone). Development builds show the code on screen (no SMS without the backend).
- **Permissions come from the server** with the user (`user.permissions`). `can()` only reads that list.
  Navigation shows tabs whose `permission` the user has; every repository re-checks with `assertCan`.
- **One account, two modes.** Users with `seller:dashboard` can switch to seller mode (different tabs).
- **Codes:** CSPRNG, stored as scrypt hashes (native), 5 attempts, 5-minute expiry, 30 s resend cooldown.
  **Sessions:** random tokens stored as SHA-256, rotated on every resume; replaying an old one revokes all.
- **App lock + session:** with the lock on, the tokens live *inside* the biometric-protected Keychain item.
- **Learn:** OTP threat model (enumeration, brute force, SIM swap), refresh-token rotation, authorization
  vs authentication, OWASP MASVS-AUTH. Contract: [`docs/api/auth.md`](api/auth.md).

### 5.12c Config-driven UI (Phase 5b)
- **One response, one file.** `GET /v1/app-config` drives theme, copy, splash, sign-in countries, tabs and
  the listing (layout, page size, sort, filters, colour swatches). `config/app-config.json` is that exact
  response: served by `npm run mock:config` AND bundled as the offline default.
- **Safe by construction:** zod-validated; bad sections fall back to the bundled ones; unknown tabs and
  filter types are dropped; tab ids map to a fixed screen registry (`navigation/routes.tsx`
  `TAB_SCREENS`), filter fields to fixed query parameters.
- **How it reaches the UI:** `useAppConfig('listing')` etc.; `AppConfigEffects` pushes `theme` into the
  theme store and `strings` into i18next (overrides over bundled text).
- **Design system:** monochrome tokens (`shared/theme/tokens.ts`), `AppHeader` (no navigation headers),
  `Drawer` + `Portal` (overlays under the app lock, never `Modal`), `IconButton`, view-drawn `Icon`.
- **Learn:** server-driven UI trade-offs, forward-compatible schemas, design tokens.

### 5.12b Shopping and wishlist (Phase 5)
- **Filters become a query** in pure functions (`shopFilters.ts`), so screens stay thin and logic is tested.
- **Keyset pagination:** the cursor carries the last row's sort key + id; each page continues "after" it.
  Fast and stable, unlike OFFSET.
- **Composition without cycles:** catalog screens take a `renderProductAccessory` prop; navigation plugs
  in the wishlist heart. Features depend on each other only through `index.ts`, in one direction.
- **Optimistic updates:** the heart flips immediately (`onMutate`), rolls back on error, then re-syncs.
- **Learn:** TanStack `useInfiniteQuery`, FlatList performance (`getItemLayout`, memoised rows), SQL `EXISTS`.

### 5.12d Bag, checkout and orders (Phase 6)
- **Money is integer paise**, priced by one pure function (`features/orders/model/pricing.ts`) used for
  the bag and for the order; the database double-checks with CHECK constraints.
- **The server decides the price.** The bag stores only variant + quantity; `placeOrder` re-reads prices
  and stock inside ONE transaction, takes stock with `UPDATE … WHERE stock >= qty`, snapshots items and
  address, and empties the bag. Any failure rolls everything back.
- **Idempotency:** one key per checkout visit (`usePlaceOrder`); a retry returns the same order.
- **Gates:** checkout waits for the integrity verdict (`useIntegrityChecksSettled`) and honours the
  `checkout` kill switch.
- **Learn:** idempotency keys, optimistic vs conditional updates, why snapshots for order history.
  Contract: [`docs/api/orders.md`](api/orders.md).

### 5.12e Seller tools (Phase 7)
- **The seller id comes from the session**, never from input; every seller query adds `seller_id = ?`.
  Order lines carry `seller_id`, so a multi-seller order shows each seller only their lines.
- **Product rules live in one pure module** (`seller/model/productForm.ts`), used by the editor for fast
  feedback and by the repository, which re-validates. Prices: `parseRupees()` (string → paise).
- **Photos:** `pickProductPhotos()` returns resized JPEG data URIs stored in the encrypted DB until
  uploads to S3 exist.
- **Learn:** multi-tenant data isolation, why validate twice, presigned uploads (next with the backend).

### 5.13 Observability: crashes, logs, analytics
- **Sentry** (`core/monitoring/crashReporter.ts`): JS and native crashes, tagged with release
  (`<bundleId>@<version>+<build>`) and environment; personal data and tokens are scrubbed.
- **Logger** (`createLogger(scope)`): console output only in dev builds; warnings and errors become crash
  breadcrumbs; everything is redacted. `console.*` is banned elsewhere.
- **Analytics** (`core/analytics/`): a typed **tracking plan** (`events.ts`); screen views are tracked
  centrally; opaque user id only; consent toggle in Settings.

### 5.14 Errors and resilience
- **Error boundaries:** one at the root and one per screen; one broken screen never kills the app.
- **Global handlers:** uncaught errors and promise rejections are logged and reported; use `runSafely()` for
  fire-and-forget promises.
- **User messages:** `toUserMessage(error)` gives translated, safe text (raw errors are never shown).

### 5.15 Force update, remote config, kill switches
- `GET /v1/app-config` returns the minimum and latest version per platform, feature flags and kill switches.
  Resolution order: network → last good cache → defaults. The result can force or nudge an update and switch
  features off without a release. Try it: edit `config/app-config.json` while the app runs.

### 5.16 Testing
| Layer | Tool | Example |
|---|---|---|
| Pure logic | Jest, table-driven `it.each` | `lockPolicy.test.ts`, `formatters.test.ts` |
| Components and screens | React Native Testing Library | `LoginScreen.test.tsx`, `RegionalSettings.test.tsx` |
| Real SQL | sql.js (`createTestDatabase()`) | `catalogData.test.ts` |
| Native modules | mocks in `jest.setup.ts` | Keychain, MMKV, freeRASP, localize |
| End to end | Maestro (`e2e/maestro`) | login → home → settings → logout |
- **Rules:** test behaviour, not implementation; each bug fix gets a regression test; coverage gates protect
  critical folders (`jest.config.js`).
- **Learn:** RNTL queries (`getByTestId`, `findBy…`), `act`, Jest mocks (`jest.mock`, `mockReturnValueOnce`).

### 5.17 Tooling and CI
- `npm run validate`: typecheck, lint (incl. architecture/i18n/formatting rules), brand check, code-map
  check, tests with coverage.
- `npm run bundle:check`: production JS bundle. Native builds: see the `verify` skill.
- GitHub Actions (`.github/workflows/ci.yml`), Dependabot, and the PR template checklist.

### 5.18 Working with AI assistants on this repo
- `AGENTS.md`: rules every AI tool loads. `CLAUDE.md`: which skill or agent to use.
- Skills (`.claude/skills/`): `roadmap-phase`, `new-feature`, `verify`, `rebrand`.
- Agents (`.claude/agents/`): `feature-builder`, `code-reviewer`, `security-auditor`.
- `docs/CODEMAP.md` keeps context small: read the map, then only the files you need.

---

## 6. Learning path
Each step builds on the previous one. The checkpoint shows you've got it.

| # | Topic | Read in the repo | Checkpoint |
|---|---|---|---|
| 1 | TypeScript + React hooks | `shared/ui/*`, `features/home` | Add a prop to `EmptyState` without breaking types |
| 2 | Project structure + lint rules | §3, `.eslintrc.js`, `docs/ARCHITECTURE.md` | Explain why `core` can't import `features` |
| 3 | Navigation | `navigation/*` | Add a typed route with a validated param |
| 4 | Zod + TanStack Query | `features/catalog/hooks`, `core/query` | Explain `staleTime`, retries and query keys |
| 5 | SQL + repositories | `core/database`, `features/catalog/data` | Write a migration + repository test |
| 6 | i18n + formatting | `core/i18n`, `core/format`, `RegionalSettings` | Add a translated, formatted price to Home |
| 7 | Networking + errors | `core/network`, `core/errors` | Explain the single-flight refresh test |
| 8 | Security | `core/security`, `docs/security/MASVS.md` | Explain why unlock reads a Keychain secret |
| 9 | Native config | `build.gradle`, `Podfile`, `SceneDelegate.swift`, `scripts/ios-env.sh` | Build a staging Android release locally |
| 10 | Testing + CI | `jest.setup.ts`, `src/test/*`, `ci.yml` | Add a regression test for a bug you fix |

---

## 7. Recipes for common tasks
- **Add a screen:** follow `.claude/skills/new-feature/SKILL.md` (model → data/api → hooks → screen →
  route adapter → tests → `npm run codemap`).
- **Add a user-facing string:** add the key to `locales/en.json`, then use `t('section.key')`. Lint stops
  hard-coded text.
- **New screen header:** `<AppHeader variant="large" title=… actions={<IconButton …/>} />` (top-level) or
  `variant="compact" onBack=…` (pushed). Never enable navigation headers.
- **Show a price/date/size:** `const format = useFormatters(); format.money(price)`, `format.date(iso)`,
  `format.size(code, 'waist')`.
- **Return from a pushed screen to a tab:** `navigation.popTo('App', { screen: 'bag' })` (React Navigation 7
  `navigate` doesn't go back).
- **Store money:** `money(amountMinor)` from `@/shared/utils/money`. Never floats.
- **Change the database schema:** add `core/database/migrations/000N_name.ts` and append it to the list. Never
  edit a released migration.
- **Add an analytics event:** declare it in `core/analytics/events.ts` (snake_case, no personal data), then
  `analytics.track(...)`.
- **Change copy, colours, tab order or filters:** edit `config/app-config.json` (dev: the mock server
  serves it live; prod: the backend sends it). No code change.
- **Add a filter category:** existing type + field → config entry only. New field → `ProductFilters`,
  `listProducts` (bound values), `MultiField` + facets, then the config entry. New type → one renderer in
  `catalog/components/filters/filterRenderers.tsx` + the schema's union.
- **Add a tab:** add its id to `TAB_IDS` (schema) and a screen to `TAB_SCREENS`, then list it in the config
  (optionally with a `permission`).
- **Guard data by role:** `assertCan(user, 'permission')` at the top of the repository method + scope SQL to `user.id`.
- **New screen look:** `Screen` already paints the ambient colour field; group content in `<GlassCard>`;
  list rows use `withAlpha(colors.surface, glass.frosted)`; tab-root lists add `useFloatingBarInset()` to
  their bottom padding. Retune colours in `config/app-config.json` (`theme.*.ambient1..3`).
- **Add an API operation:** add it to `docs/api/openapi.yaml` with `x-repository-method`; the contract test
  (`src/test/openapiContract.test.js`) fails until every repository method is mapped.
- **Glass look:** wrap content in `<GlassSurface>` (Liquid Glass on iOS 26+, frosted fallback elsewhere;
  `tone="onImage"` over photos). Sticky bottom buttons: `<GlassActionBar>`. Photo backgrounds:
  `<PhotoBackdrop source={images.x} scrim={onImage.scrim} />`. Details: `docs/phases/08-audit-polish.md`.
- **Protect a sensitive screen:** call `useScreenCaptureProtection()` at the top of the screen.
- **Rebrand:** edit `brand.config.json` → `npm run brand:apply` → `npm run brand:check`.
- **Something's broken in the environment/build:** `docs/TROUBLESHOOTING.md` and the `verify` skill pitfalls.

---

## 8. Glossary
| Term | Meaning |
|---|---|
| **Slice / feature** | A self-contained product area folder (`features/<name>`) |
| **Public API (`index.ts`)** | The only file other modules may import from a feature |
| **Route adapter** | Component in `navigation/routes.tsx` that turns route params into screen props |
| **Repository** | Interface for data access, so SQLite can be swapped for an API |
| **Migration** | A numbered, append-only schema change |
| **Minor units** | The smallest currency unit (paise for INR); money is stored as integers |
| **UTC / IANA zone** | Universal time for storage / named time zones like `Asia/Kolkata` for display |
| **SQLCipher** | SQLite with whole-file AES-256 encryption |
| **Keychain / Keystore** | OS-protected secret storage (iOS / Android) |
| **RASP** | Runtime Application Self-Protection (freeRASP): detects compromised environments |
| **MASVS** | OWASP Mobile Application Security Verification Standard (our security checklist) |
| **Flavor / scheme / configuration** | Android / iOS ways to build per-environment apps |
| **Kill switch / feature flag** | Remote switches to disable or enable features without a release |
| **Force update** | Backend-controlled minimum app version |
| **Breadcrumb** | A logged event attached to a later crash report for context |
| **Single-flight** | Many concurrent requests share one in-progress operation (token refresh) |
