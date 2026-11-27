import type React from 'react';
import * as Sentry from '@sentry/react-native';

import { appInfo } from '@/core/config/appInfo';
import { env, isProduction } from '@/core/config/env';

import { redact, redactString } from './redact';

/**
 * Vendor-neutral crash reporting facade. Application code depends on this module,
 * never on `@sentry/react-native` directly, so the vendor can be swapped in one file.
 *
 * Captures: JS exceptions, unhandled promise rejections (Sentry's default
 * ReactNativeErrorHandlers integration), native iOS/Android crashes (enableNative),
 * ANRs/app hangs, and release/dist/environment tagging so every event is traceable
 * to an exact binary.
 */
export type Severity = 'debug' | 'info' | 'warning' | 'error' | 'fatal';

export interface CrashContext {
  /** Low-cardinality grouping tags, e.g. { feature: 'catalog' } */
  tags?: Record<string, string>;
  /** Extra diagnostic data — always redacted before sending. */
  extra?: Record<string, unknown>;
}

export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

let enabled = false;

export const crashReporter = {
  init(): void {
    if (!env.SENTRY_DSN) {
      // Release builds cannot reach this branch: scripts/check-release-env.js
      // blocks staging/production builds without a DSN.
      return;
    }
    Sentry.init({
      dsn: env.SENTRY_DSN,
      environment: env.APP_ENV,
      release: appInfo.release,
      dist: appInfo.buildNumber,
      enableNative: true,
      enableNativeCrashHandling: true,
      enableAppHangTracking: true,
      sendDefaultPii: false,
      attachStacktrace: true,
      tracesSampleRate: isProduction ? 0.2 : 1.0,
      integrations: [navigationIntegration],
      beforeSend(event) {
        if (event.request?.headers) {
          event.request.headers = redact(event.request.headers);
        }
        if (event.extra) {
          event.extra = redact(event.extra);
        }
        return event;
      },
      beforeBreadcrumb(breadcrumb) {
        if (breadcrumb.message) {
          breadcrumb.message = redactString(breadcrumb.message);
        }
        if (breadcrumb.data) {
          breadcrumb.data = redact(breadcrumb.data);
        }
        return breadcrumb;
      },
    });
    Sentry.setTag('platform', appInfo.platform);
    enabled = true;
  },

  get isEnabled(): boolean {
    return enabled;
  },

  captureException(error: unknown, context?: CrashContext): void {
    if (!enabled) {
      return;
    }
    Sentry.captureException(error, {
      tags: context?.tags,
      extra: context?.extra ? redact(context.extra) : undefined,
    });
  },

  captureMessage(message: string, level: Severity = 'info', context?: CrashContext): void {
    if (!enabled) {
      return;
    }
    Sentry.captureMessage(redactString(message), {
      level,
      tags: context?.tags,
      extra: context?.extra ? redact(context.extra) : undefined,
    });
  },

  addBreadcrumb(
    category: string,
    message: string,
    data?: Record<string, unknown>,
    level: Severity = 'info',
  ): void {
    if (!enabled) {
      return;
    }
    Sentry.addBreadcrumb({ category, message, data, level });
  },

  /** Only an opaque internal id is attached — never email, name or phone. */
  setUser(user: { id: string } | null): void {
    if (!enabled) {
      return;
    }
    Sentry.setUser(user ? { id: user.id } : null);
  },

  setTag(key: string, value: string): void {
    if (!enabled) {
      return;
    }
    Sentry.setTag(key, value);
  },

  /** Wraps the root component so Sentry can attach touch/profiling instrumentation. */
  /**
   * Sentry's root wrapper (app-start span, touch breadcrumbs) only when Sentry is running: wrapping
   * without `init` (development, no DSN) makes Sentry warn on every launch. Called after bootstrap.
   */
  wrap<P extends Record<string, unknown>>(
    component: React.ComponentType<P>,
  ): React.ComponentType<P> {
    return enabled ? Sentry.wrap(component) : component;
  },
};
