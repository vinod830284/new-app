import { useCallback, useRef } from 'react';

import { analytics } from '@/core/analytics/analytics';
import { crashReporter, navigationIntegration } from '@/core/monitoring/crashReporter';

import { navigationRef } from './navigationRef';

/**
 * Centralised screen tracking: every screen view is recorded exactly once here
 * (analytics + crash-report breadcrumb + Sentry navigation performance spans),
 * so no screen needs its own tracking call.
 */
export function useNavigationTelemetry() {
  const currentRouteName = useRef<string | undefined>(undefined);

  const trackCurrentRoute = useCallback(() => {
    const name = navigationRef.getCurrentRoute()?.name;
    if (!name || name === currentRouteName.current) {
      return;
    }
    currentRouteName.current = name;
    analytics.screen(name);
    crashReporter.addBreadcrumb('navigation', `Screen: ${name}`);
  }, []);

  const onReady = useCallback(() => {
    navigationIntegration.registerNavigationContainer(navigationRef);
    trackCurrentRoute();
  }, [trackCurrentRoute]);

  return { onReady, onStateChange: trackCurrentRoute };
}
