import { env } from '@/core/config/env';

import { crashReporter } from './crashReporter';
import { redact } from './redact';

/**
 * Structured, levelled logger.
 *
 * - Console output only in __DEV__ builds (no debug logs shipped to production).
 * - Minimum level is configured per environment via LOG_LEVEL.
 * - warn/error become crash-report breadcrumbs, so a crash arrives with the
 *   events that preceded it; `error` also reports the exception (opt out with
 *   `report: false` when the caller already reported it).
 * - Every payload is redacted (tokens, passwords, auth headers).
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_WEIGHT: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface LogContext {
  [key: string]: unknown;
}

export interface ErrorLogOptions {
  /** Set false when the error was already sent to the crash reporter. */
  report?: boolean;
  tags?: Record<string, string>;
}

function shouldLog(level: LogLevel): boolean {
  return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[env.LOG_LEVEL];
}

function write(level: LogLevel, scope: string, message: string, context?: LogContext): void {
  if (!__DEV__) {
    return;
  }
  const line = `[${level.toUpperCase()}] [${scope}] ${message}`;
  const payload = context ? redact(context) : '';
  switch (level) {
    case 'debug':
      console.debug(line, payload);
      break;
    case 'info':
      console.info(line, payload);
      break;
    case 'warn':
      console.warn(line, payload);
      break;
    case 'error':
      console.error(line, payload);
      break;
  }
}

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, error?: unknown, context?: LogContext, options?: ErrorLogOptions): void;
}

/** Creates a logger bound to a scope, e.g. `createLogger('auth')`. */
export function createLogger(scope: string): Logger {
  return {
    debug(message, context) {
      if (shouldLog('debug')) {
        write('debug', scope, message, context);
      }
    },
    info(message, context) {
      if (shouldLog('info')) {
        write('info', scope, message, context);
        crashReporter.addBreadcrumb(scope, message, context ? redact(context) : undefined, 'info');
      }
    },
    warn(message, context) {
      if (shouldLog('warn')) {
        write('warn', scope, message, context);
        crashReporter.addBreadcrumb(
          scope,
          message,
          context ? redact(context) : undefined,
          'warning',
        );
      }
    },
    error(message, error, context, options) {
      write('error', scope, message, { ...context, error });
      crashReporter.addBreadcrumb(scope, message, context ? redact(context) : undefined, 'error');
      if (options?.report !== false && error !== undefined) {
        crashReporter.captureException(error, {
          tags: { scope, ...options?.tags },
          extra: { message, ...context },
        });
      }
    },
  };
}
