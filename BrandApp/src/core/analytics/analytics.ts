import PostHog from 'posthog-react-native';

import { appInfo } from '@/core/config/appInfo';
import { env } from '@/core/config/env';
import { createLogger } from '@/core/monitoring/logger';

import type { AnalyticsEventMap, AnalyticsEventName } from './events';

/**
 * Vendor-neutral analytics facade. Screens and hooks call `analytics.track(...)`
 * with a typed event from the tracking plan (events.ts); only the adapter below
 * knows about PostHog.
 *
 * - Screen views are tracked once, centrally, from navigation state
 *   (navigation/useNavigationTelemetry.ts) — not ad hoc in screens.
 * - App lifecycle events (installed/updated/opened/backgrounded) come from the SDK.
 * - Each environment uses its own project key, so dev/QA data never pollutes
 *   production dashboards; every event also carries `environment` and `release`.
 * - Users are identified by an opaque internal id only; consent is respected
 *   via `setEnabled` (Settings → "Share usage analytics").
 */
type Properties = Record<string, string | number | boolean>;

export interface AnalyticsAdapter {
  track(name: string, properties: Properties): void;
  screen(name: string, properties: Properties): void;
  identify(userId: string): void;
  reset(): void;
  setEnabled(enabled: boolean): void;
}

const log = createLogger('analytics');

function createPostHogAdapter(apiKey: string): AnalyticsAdapter {
  const client = new PostHog(apiKey, {
    host: env.POSTHOG_HOST,
    captureAppLifecycleEvents: true,
  });
  client
    .register({ environment: env.APP_ENV, release: appInfo.release })
    .catch(error => log.warn('Failed to register super properties', { error: String(error) }));
  return {
    track: (name, properties) => client.capture(name, properties),
    screen: (name, properties) => {
      client
        .screen(name, properties)
        .catch(error => log.warn('screen() failed', { error: String(error) }));
    },
    identify: userId => client.identify(userId),
    reset: () => client.reset(),
    setEnabled: enabled => {
      (enabled ? client.optIn() : client.optOut()).catch(error =>
        log.warn('Failed to update analytics consent', { error: String(error) }),
      );
    },
  };
}

/** Development adapter: makes the tracking plan visible in the console. */
function createDebugAdapter(): AnalyticsAdapter {
  return {
    track: (name, properties) => log.debug(`track ${name}`, properties),
    screen: (name, properties) => log.debug(`screen ${name}`, properties),
    identify: () => log.debug('identify'),
    reset: () => log.debug('reset'),
    setEnabled: enabled => log.debug('setEnabled', { enabled }),
  };
}

const noopAdapter: AnalyticsAdapter = {
  track: () => undefined,
  screen: () => undefined,
  identify: () => undefined,
  reset: () => undefined,
  setEnabled: () => undefined,
};

let adapter: AnalyticsAdapter = noopAdapter;
let enabled = true;

export const analytics = {
  init(options: { enabled: boolean }): void {
    if (env.POSTHOG_API_KEY) {
      adapter = createPostHogAdapter(env.POSTHOG_API_KEY);
    } else if (__DEV__) {
      adapter = createDebugAdapter();
    }
    // Release builds without a key are blocked by scripts/check-release-env.js.
    analytics.setEnabled(options.enabled);
  },

  /** Test seam / vendor swap. */
  useAdapter(next: AnalyticsAdapter): void {
    adapter = next;
  },

  track<E extends AnalyticsEventName>(name: E, properties: AnalyticsEventMap[E]): void {
    if (!enabled) {
      return;
    }
    try {
      adapter.track(name, properties as Properties);
    } catch (error) {
      // Analytics must never break a user flow.
      log.warn('track failed', { name, error: String(error) });
    }
  },

  screen(name: string, properties: Properties = {}): void {
    if (!enabled) {
      return;
    }
    try {
      adapter.screen(name, properties);
    } catch (error) {
      // Analytics must never break navigation.
      log.warn('screen failed', { name, error: String(error) });
    }
  },

  identify(userId: string): void {
    adapter.identify(userId);
  },

  reset(): void {
    adapter.reset();
  },

  setEnabled(next: boolean): void {
    enabled = next;
    adapter.setEnabled(next);
  },
};
