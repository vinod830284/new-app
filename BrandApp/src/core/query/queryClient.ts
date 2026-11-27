import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import { isAppError, toAppError } from '@/core/errors/AppError';
import { createLogger } from '@/core/monitoring/logger';

/**
 * Server state lives in TanStack Query — never in global stores.
 *
 * Policy:
 *  - retry transient failures (network/timeout/5xx) up to 2 times with backoff;
 *    never retry 4xx, auth or validation failures
 *  - every failed query/mutation is logged once, centrally (no per-screen catch)
 *  - refetch when the app returns to the foreground (focusManager below)
 */
const log = createLogger('query');
const MAX_RETRIES = 2;

export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < MAX_RETRIES && toAppError(error).isRetryable;
}

export type FailureSeverity = 'ignore' | 'breadcrumb' | 'report';

/**
 * Decides how a failed query/mutation is recorded:
 *  - ignore:     cancellations (user navigated away)
 *  - breadcrumb: typed AppErrors. They are either expected and user-recoverable (offline,
 *                wrong password, 404…) or were already reported where they happened
 *                ('contract' is reported by httpClient). Reporting them here would create
 *                false or duplicate crash reports.
 *  - report:     anything that is not an AppError, i.e. a genuinely unexpected throw.
 */
export function classifyFailure(error: unknown): FailureSeverity {
  if (!isAppError(error)) {
    return 'report';
  }
  if (error.kind === 'cancelled') {
    return 'ignore';
  }
  return error.kind === 'unknown' ? 'report' : 'breadcrumb';
}

function reportFailure(kind: 'query' | 'mutation', key: unknown, error: unknown): void {
  const severity = classifyFailure(error);
  if (severity === 'ignore') {
    return;
  }
  const appError = toAppError(error);
  // Only the key's "path" (e.g. ["catalog","products"]), never its params: they can hold the user's
  // search text or ids, which don't belong in crash reports.
  const path = Array.isArray(key) ? key.filter(part => typeof part === 'string').slice(0, 2) : [];
  const context = { key: path.join('/'), kind: appError.kind, status: appError.status };
  if (severity === 'breadcrumb') {
    // info, not warn: expected failures (e.g. a wrong password) are normal user behaviour.
    // Still recorded as a crash-report breadcrumb, without raising dev warning toasts.
    log.info(`${kind} failed`, context);
  } else {
    log.error(`${kind} failed unexpectedly`, error, context);
  }
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => reportFailure('query', query.queryKey, error),
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) =>
        reportFailure('mutation', mutation.options.mutationKey ?? 'anonymous', error),
    }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        retryDelay: attempt => Math.min(1_000 * 2 ** attempt, 8_000),
        refetchOnWindowFocus: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export const queryClient = createQueryClient();

/** Treat "app became active" as window focus so stale queries refresh. */
export function startAppFocusTracking(): () => void {
  const onChange = (status: AppStateStatus) => focusManager.setFocused(status === 'active');
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}
