# AppBlueprint

A production-grade **React Native CLI** reference app. The product features are deliberately small
(sign-in, product list/search/detail, settings). The infrastructure around them is what a real app
needs from day one: crash reporting, analytics, error boundaries, a backend-controlled force update,
remote flags and kill switches, typed and validated networking, secure session handling, environment
separation, release tracking, and tests that protect the business-critical paths.

| | |
|---|---|
| React Native | 0.88 (New Architecture, Hermes) · React 19.3 · TypeScript 6 (strict) |
| Navigation | React Navigation 7 (native stack + bottom tabs, fully typed, deep links) |
| Server state | TanStack Query 5 |
| Client state | Zustand 5 (session, persisted preferences) |
| Validation | Zod 4 (env, API responses, remote config, forms, deep links, push payloads) |
| Storage | Keychain/Keystore (`react-native-keychain`) for tokens · MMKV for everything else |
| Observability | Sentry (JS + native crashes, release health) · PostHog (analytics) · structured logger |
| Config | `react-native-config` + Android product flavors (dev / qa / staging / prod) |
| Testing | Jest + React Native Testing Library · Maestro E2E |
| CI | GitHub Actions (typecheck, lint, format, tests + coverage gates, audit, signed Android build) |

Demo backend: [dummyjson.com](https://dummyjson.com) (user `emilys` / `emilyspass`). The app-config
backend (force update, flags, kill switches) runs locally from `mock-server/`.

## Getting started

Requirements: **Node ≥ 22.11** (see `.nvmrc`), JDK 17, Android SDK, Xcode + CocoaPods (macOS).

```bash
npm install
npm run pods                 # iOS only (bundle install once first)
npm run mock:config          # app-config backend on :4000 (keep running)
npm run android:reverse      # Android emulator → localhost:4000
npm start                    # Metro
npm run android              # dev flavor  (or: npm run ios)
```

### Trying the production safeguards
Edit `mock-server/app-config.json` while the app runs (it is re-read on every request; the app
re-fetches on foreground):
- `update.android.minimumVersion: "9.0.0"` → blocking **Force update** screen
- `update.android.latestVersion: "9.0.0"` → dismissible **soft update** banner
- `features.productSearch: false` → search field disappears (feature flag)
- `killSwitches.productDetail: true` → product detail shows "temporarily unavailable"

Deep links: `npx uri-scheme open "appblueprint://products/5" --android`

## Scripts
| Script | Purpose |
|---|---|
| `npm run validate` | typecheck + lint + tests with coverage gates (what CI runs) |
| `npm test` / `test:ci` | unit, component and integration tests |
| `npm run e2e` | Maestro critical-path flows (`e2e/maestro`) |
| `npm run env:check -- production` | release gate for an env file |
| `npm run version:sync -- <build>` | push `package.json` version to iOS |
| `npm run release:android` | gated, signed production AAB |

## Project structure
```
src/
  app/          composition root: bootstrap, providers, offline banner
  navigation/   typed navigators, deep links, route adapters, screen telemetry, push routing
  features/     vertical slices — auth, products, settings (each with api/ model/ hooks/ screens/ index.ts)
  core/         infrastructure — config, network, query, storage, monitoring, analytics, errors,
                remoteConfig, appUpdate
  shared/       design system — theme tokens, UI primitives, generic hooks/utils
docs/           ARCHITECTURE · PRODUCTION_READINESS · RELEASE · adr/
```
Layer boundaries are enforced by ESLint. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Documentation
- [Architecture](docs/ARCHITECTURE.md): layers, state ownership, data flow, adding a feature
- [Production readiness](docs/PRODUCTION_READINESS.md): mandatory capabilities with evidence and known gaps
- [Release process](docs/RELEASE.md): versioning, environments, rollout, emergency levers
- [ADRs](docs/adr): why CLI over Expo, state management, observability, no OTA
- [AGENTS.md](AGENTS.md): rules for contributors and AI assistants

## Configuration and secrets
`.env.<environment>` files are committed and contain **only public values** (they are compiled into
the binary). Sentry DSNs and PostHog keys are injected by CI from GitHub Environments. Signing
keys and the Sentry auth token are CI secrets only. For local release builds without a Sentry token,
set `SENTRY_DISABLE_AUTO_UPLOAD=true`.
