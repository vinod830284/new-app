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

function reportFailure(kind: 'query' | 'mutation', key: unknown, error: unknown): void {
  const appError = toAppError(error);
  if (appError.kind === 'cancelled') {
    return;
  }
  const context = { key: JSON.stringify(key), kind: appError.kind, status: appError.status };
  // Expected, user-recoverable failures are breadcrumbs; unexpected ones are reported.
  if (isAppError(error) && error.kind !== 'unknown' && error.kind !== 'validation') {
    log.warn(`${kind} failed`, context);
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
