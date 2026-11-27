# Rules for AI assistants and contributors

This is a **React Native CLI** app (not Expo). Read `docs/ARCHITECTURE.md` before changing structure.

## Non-negotiables
- Respect layer boundaries: `app → navigation → features → core → shared`. Never import a feature's internals
  from outside it — only `@/features/<name>` (its `index.ts`). `core/` and `shared/` never import features.
- UI (`screens/`, `components/`) never calls `fetch`, `apiClient`, or `api/` modules — use a feature hook.
- Server data goes through TanStack Query hooks with a key factory. Don't copy server data into Zustand/state.
- Every API response is validated with a zod schema in the feature's `api/` file and mapped to a domain type.
- Tokens/secrets only via `core/storage/secureStorage`. Never in MMKV, stores, logs, analytics or crash reports.
- No `console.*` — use `createLogger(scope)`. No `any`. No inline styles; use theme tokens.
- New analytics events must be declared in `src/core/analytics/events.ts` (snake_case, no PII).
- Every screen handles loading, empty, error (with retry) and offline states.
- Screens receive navigation as callbacks; route params are validated in `navigation/routes.tsx`.
- Risky features get a remote flag or kill switch in `remoteConfig.schema.ts`.
- Use `runSafely(promise, 'name')` instead of floating promises.

## Before declaring a task done
```bash
npm run typecheck && npm run lint && npm test
```
Add or update tests for business logic and for screen states. Don't lower coverage thresholds.
