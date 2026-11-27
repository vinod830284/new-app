# BrandApp — clothing marketplace (mobile)

React Native **CLI** app for a clothing brand with **buyer and seller** roles. It is built from the
verified AppBlueprint foundation: crash reporting, analytics, error boundaries, backend-controlled
force update, remote flags, typed/validated networking, secure session storage, environments and CI.

Plan, product decisions and phase status: **[docs/ROADMAP.md](docs/ROADMAP.md)**.

## Rebranding: one file
All brand values live in **`brand.config.json`**: display name, legal name, tagline, application
id, URL scheme, web host, support email and store links. Colours, UI copy, tabs and filters live in
[`config/app-config.json`](config/app-config.json) (the app-config API response; see [`docs/api`](docs/api/README.md)).

```bash
# 1. edit brand.config.json
npm run brand:apply   # syncs iOS (bundle ids, display names, URL schemes per configuration)
npm run brand:check   # fails if src/ hard-codes brand values or iOS is out of sync (runs in CI)
```
Android (`android/app/build.gradle`) and the JS app read the file directly. Per-environment
identities are derived automatically:

| Environment | App id | Launcher name | URL scheme | Link host |
|---|---|---|---|---|
| development | `<id>.dev` | `<Name> Dev` | `<scheme>-dev://` | `dev.<host>` |
| qa (Android) | `<id>.qa` | `<Name> Qa` | `<scheme>-qa://` | `qa.<host>` |
| staging (Android) | `<id>.staging` | `<Name> Staging` | `<scheme>-staging://` | `staging.<host>` |
| production | `<id>` | `<Name>` | `<scheme>://` | `<host>` |

⚠️ `applicationId` and `urlScheme` must not change after the first store release; stores treat a
new id as a different app. Display name, emails and links can change any time.

## Getting started
Requirements: **Node ≥ 22.11** (`.nvmrc`), JDK 17, Android SDK, Xcode + CocoaPods.

```bash
npm install
npm run pods                 # iOS (run `bundle install` once first)
npm run mock:config          # app-config backend on :4000 (force update, flags)
npm run android:reverse      # Android emulator → localhost:4000
npm start
npm run android              # dev flavor   |   npm run ios  (Debug = development)
```
Temporary demo sign-in (replaced in Phase 4): `emilys` / `emilyspass`.

## Quality gates
| Command | What it checks |
|---|---|
| `npm run validate` | typecheck · lint (incl. architecture boundaries) · brand check · tests + coverage gates |
| `npm run bundle:check` | production JS bundle builds (catches Babel/Metro issues Jest can't) |
| `npm run e2e` | Maestro flows against the dev build |

## Documentation
[**Developer guide**](docs/DEVELOPER_GUIDE.md) · [Roadmap](docs/ROADMAP.md) · [Phase records](docs/phases/README.md) · [MASVS](docs/security/MASVS.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Production readiness](docs/PRODUCTION_READINESS.md) · [Release](docs/RELEASE.md) · [ADRs](docs/adr) · [Contributor/AI rules](AGENTS.md)
