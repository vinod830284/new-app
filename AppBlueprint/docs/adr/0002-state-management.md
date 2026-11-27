# ADR 0002 — TanStack Query for server state, Zustand for client state

**Status:** Accepted

**Context.** Most app state is a cache of server data; storing it in a global store leads to manual
loading flags, stale data and duplicated fetch logic.

**Decision.** Server state → TanStack Query (caching, dedupe, retries, refetch on focus/reconnect,
cancellation). The little remaining global client state (session status, preferences) → small Zustand
stores with selectors. Tokens are never in any store.

**Consequences.** No Redux boilerplate; every store is small enough to read in one screen. Developers must
learn query keys and invalidation — mitigated by per-feature key factories.
