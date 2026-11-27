# Architecture

## Goals
Built to be maintained for 3–5 years by several developers: features can be added without
touching each other, infrastructure can be replaced in one place, and every production failure
is observable and traceable to a release.

## Layers and dependency direction

```
index.js ─► app/ ─► navigation/ ─► features/* ─► core/ ─► shared/
                                        │                 ▲
                                        └─────────────────┘
```

| Layer | Contains | May import | Must NOT import |
|---|---|---|---|
| `src/app` | Composition root, bootstrap, global providers | everything | — |
| `src/navigation` | Navigators, typed routes, deep links, route adapters, screen telemetry | features (public API), core, shared | feature internals |
| `src/features/<name>` | Vertical slice: `api/` (DTO + mapping), `model/` (domain types, stores, services), `hooks/`, `components/`, `screens/`, `index.ts` (public API) | own internals, other features **via `index.ts` only**, core, shared | navigation, other features' internals |
| `src/core` | App-wide infrastructure: config, HTTP, query client, storage, monitoring, analytics, errors, remote config, app update | core, shared | features, navigation, app |
| `src/shared` | Design system (tokens, theme, UI primitives), generic hooks/utils | shared | everything else |

These rules are **enforced by ESLint** (`no-restricted-imports` overrides in `.eslintrc.js`), so they
cannot erode silently. Additional rule: `screens/` and `components/` cannot import `api/` modules or
the HTTP client — UI talks to data only through hooks.

## Key decisions

### State ownership
| Kind of state | Where it lives | Example |
|---|---|---|
| Server state | TanStack Query (cache, dedupe, retry, refetch-on-focus, offline pause) | remote config, (later) catalog |
| Global client state | Small, single-purpose Zustand stores with narrow selectors | `sessionStore` (status + user) |
| Persistent preferences | Zustand `persist` on MMKV (synchronous hydration) | `preferencesStore` |
| Secrets | Keychain / Keystore only, never in a store | access/refresh tokens |
| Local UI state | `useState` in the component | form fields, banner dismissed |
| Derived state | Computed (`select`, `useMemo`), never stored | cart totals, flattened pages |

There is no Redux and no React Context for data: TanStack Query + two tiny stores cover all needs
without a god store.

### Data layer
`core/network/httpClient.ts` is a ~150-line typed wrapper over `fetch`:
timeout + caller cancellation, bearer injection, **single-flight token refresh**, typed `AppError`
mapping, and **zod validation of every response**. Each backend service gets its own client
(`core/network/clients.ts`). Features define DTO schemas in `api/` and map them to domain types
before anything leaves the file, so a backend contract change touches one mapper.

Retry policy lives only in the query client (`shouldRetry`: transient errors only, max 2) to avoid
retry multiplication.

### Local data: encrypted SQLite
```
DatabaseGate (app/) ─► prepareLocalData ─► getDatabase() ─► seeders (features/*/data)
                                              │
     Keychain/Keystore: 256-bit random key ───┤  (WHEN_UNLOCKED_THIS_DEVICE_ONLY)
     op-sqlite + SQLCipher (AES-256) ─────────┤  fails closed if SQLCipher is missing
     PRAGMA foreign_keys = ON ────────────────┤
     migrations (PRAGMA user_version) ────────┘  forward-only, one transaction each
```
- **Contract**: `core/database/types.ts` (`SqlDatabase`). Repositories depend on it, never on a driver.
  Tests run the same SQL through sql.js (`src/test/sqlJsDatabase.ts`).
- **Repositories**: interface in `features/<x>/model/`, SQLite implementation in `features/<x>/data/`,
  the active instance exported from `features/<x>/data/index.ts` (the one line that changes for the API).
- **Rules**: bound parameters only; every row validated with zod; access rules (e.g. buyers see only
  active products of approved sellers) are enforced **in the query**, not in the UI.
- **Migrations**: `core/database/migrations/000N_<name>.ts`, append-only, never edited after release.
- **Key safety**: the driver rejects any key that isn't 64 hex characters. An empty key would make op-sqlite
  create a *plaintext* database.
- **Recovery** (narrow): delete and rebuild only if the key was just created **and** SQLite says NOTADB.
  BUSY, I/O and disk-full errors, or an existing key that fails, are surfaced, never wiped.
- **Fresh install**: `core/storage/installGuard.ts` clears Keychain items left by a previous install
  (iOS keeps them after uninstall).

### Security layer (`core/security`)
- `integrity.ts` is the only file that imports freeRASP. Threats go through `threatPolicy.ts` into
  block or report decisions; `SecurityGate` (outermost gate) shows a non-dismissible screen on block.
- App lock: `AppLockGate` overlays a lock screen on top of the still-mounted app. Unlocking reads a
  Keychain/Keystore secret gated by biometrics or the passcode. The timing rules live in `lockPolicy.ts`.
- Sensitive screens call `useScreenCaptureProtection()` (ref-counted).
- Record of decisions and the security review: `docs/phases/02-security-hardening.md`; status: `docs/security/MASVS.md`.

### Dependency inversion
`core/` never imports features. Auth plugs into the HTTP layer through
`configureHttpAuth({ getAccessToken, refreshAccessToken, onSessionExpired })`, registered by
`authService.install()` at bootstrap. Screens are navigation-agnostic: route adapters in
`navigation/routes.tsx` translate params → props and actions → callbacks.

### Navigation
React Navigation (native stack + bottom tabs), fully typed param lists with a global
`RootParamList` declaration. Auth gating renders different screen sets, so signed-out users cannot
reach authenticated screens by back-navigation or deep link. Every route is wrapped in its own
error boundary. Screen views are tracked once in `useNavigationTelemetry`.

### Startup sequence
```
index.js
  └─ bootstrap(): crash reporting → global handlers → analytics(consent) → network/focus
                  monitoring → auth handlers → restore session (async)
  └─ <App>: ErrorBoundary → SafeArea → QueryClient → AppUpdateGate → RootNavigator
                                                         │
          remote config (cache → network, 5s timeout) ───┘ force / soft / none
```

### Force update flow
```
App launch / foreground
  → useRemoteConfig (cached value applied synchronously, refreshed from network)
  → evaluateUpdate(installedVersion, config.update[platform])
      installed < minimumVersion → ForceUpdateScreen (blocking) → store URL
      installed < latestVersion  → SoftUpdateBanner (dismissible)
      otherwise                  → app
  Network failure → last-known-good cache → bundled defaults (fail open)
```

## Adding a feature (checklist)
1. `src/features/<name>/{api,model,hooks,screens,components}` + `index.ts` exporting only what others need.
2. DTO zod schemas + mappers in `api/`; domain types in `model/types.ts`.
3. Query-key factory + hooks in `hooks/`.
4. Screens receive navigation as callbacks; add a route adapter + typed params in `navigation/`.
5. New analytics events go in `core/analytics/events.ts`.
6. Risky? Add a flag / kill switch to `remoteConfig.schema.ts`.
7. Tests next to the code: business logic + screen states (loading/empty/error).

## Scaling notes
- **More features/teams:** vertical slices + lint-enforced boundaries keep merge conflicts local;
  `CODEOWNERS` per `src/features/*` is the next step at ~5+ developers.
- **More backends:** add a client in `clients.ts` + env key; features stay unchanged.
- **Monorepo:** `core/` and `shared/` are already dependency-free of features, so they can be
  extracted into packages without refactoring.
