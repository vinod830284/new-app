---
name: new-feature
description: Add a feature slice, screen, or API endpoint to BrandApp following its architecture (api/model/hooks/screens/index.ts, route adapter, typed params, tests). Use whenever creating or extending a feature under src/features.
---

# New feature / screen / endpoint

Follow the steps in order; skip the ones that don't apply. Copy patterns from an **existing file of the
same kind** (find it in `docs/CODEMAP.md`) rather than inventing new ones.

## 1. Locate
- Read `docs/CODEMAP.md`, then the target feature's `index.ts`.
- New feature folder: `src/features/<name>/{api,model,hooks,components,screens}` + `index.ts`.

## 2. Model (`model/`)
- `types.ts`: domain types only, independent of the backend. Money = `{ amountMinor: number; currency: CurrencyCode }`.
  Dates = ISO-8601 UTC strings. Ids = branded strings where it helps (`type ProductId = string & { __brand: 'ProductId' }`).
- Business rules as **pure functions** (easy to test) in `model/*.ts`.
- Global client state only if truly global: a small Zustand store with selector hooks. Never server data, never secrets.

## 3. Data (`api/` or repository)
- Define DTO zod schemas in the `api/` file and map DTO → domain before returning. DTO types never leave the file.
- HTTP: `apiClient.request(path, { schema, signal })`. Local data (Phase 1+): implement the feature's
  repository interface; the UI must not know which one is in use.

## 4. Hooks (`hooks/`)
```ts
export const fooKeys = { all: ['foo'] as const, list: (q: string) => [...fooKeys.all, 'list', { q }] as const };
export function useFooList(q: string) {
  return useQuery({ queryKey: fooKeys.list(q), queryFn: ({ signal }) => fooApi.list({ q, signal }) });
}
```
Mutations invalidate the narrowest key. Derived data via `select`, not state.

## 5. Screen (`screens/`)
- Props in, callbacks out (`onOpenItem(id)`); **no navigation imports**.
- Render loading → error (`ErrorState` + retry, `toUserMessage(error)`) → empty (`EmptyState`) → data.
- `Screen` wrapper with correct `edges`; `AppText`/`Button`/`TextField`; theme tokens; `testID`s on interactive elements.
- Lists: `FlatList` with module-level `keyExtractor`, fixed-height rows + `getItemLayout`, `memo` rows with `useCallback` handlers.
- User-visible strings go through i18n once Phase 3 lands; money/dates through the preference formatters.

## 6. Wire navigation (`src/navigation/`)
- Add params to `types.ts`, an adapter to `routes.tsx` (validate params with zod; invalid → friendly EmptyState),
  register in the navigator, add the path to `linking.ts` only if it must be deep-linkable.
- Role-restricted screens live only in that role's navigator.

## 7. Cross-cutting
- New analytics events → `core/analytics/events.ts`. Risky → flag/kill switch in `remoteConfig.schema.ts`.
- Export only what other modules need from `index.ts`.

## 8. Tests (colocated `*.test.ts(x)`)
- Pure model functions: table-driven (`it.each`).
- Screens: `renderWithProviders` + `mockFetch` (or a fake repository): loading, empty, error→retry, success, permissions.
- Run only the touched test files while iterating: `npx jest src/features/<name>`.

## 9. Finish
`npm run codemap` → `npm run validate` → `npm run bundle:check`. Report the results.
