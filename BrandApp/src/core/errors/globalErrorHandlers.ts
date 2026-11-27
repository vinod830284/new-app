import { createLogger } from '@/core/monitoring/logger';

/**
 * Global safety nets for errors that escape React and the data layer.
 *
 * - Uncaught JS exceptions: we chain onto ErrorUtils so our structured log/breadcrumb
 *   is recorded, then delegate to the previous handler (Sentry's, which reports the
 *   crash, followed by React Native's default red-box/terminate behaviour).
 * - Unhandled promise rejections: reported by Sentry's ReactNativeErrorHandlers
 *   integration (enabled by default in crashReporter.init). `runSafely` below is the
 *   approved way to fire-and-forget a promise so rejections are never silent.
 * - Query/mutation failures: handled centrally in core/query/queryClient.ts.
 */
const log = createLogger('global');

let installed = false;

export function installGlobalErrorHandlers(): void {
  if (installed) {
    return;
  }
  installed = true;

  const previousHandler = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    // Sentry's handler (previousHandler) reports the exception itself.
    log.error(
      isFatal ? 'Fatal uncaught exception' : 'Uncaught exception',
      error,
      { isFatal },
      { report: false },
    );
    previousHandler(error, isFatal);
  });
}

/**
 * Fire-and-forget a promise without losing its rejection. Use instead of `void promise`.
 */
export function runSafely(promise: Promise<unknown>, operation: string): void {
  promise.catch((error: unknown) => {
    log.error(`Background operation failed: ${operation}`, error, { operation });
  });
}
