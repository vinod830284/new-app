// Translations must be ready before anything renders or formats a message.
import '@/core/i18n/i18n';
import { analytics } from '@/core/analytics/analytics';
import { installGlobalErrorHandlers, runSafely } from '@/core/errors/globalErrorHandlers';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { startIntegrityMonitoring } from '@/core/security/integrity';
import { createLogger } from '@/core/monitoring/logger';
import { startNetworkMonitoring } from '@/core/network/networkStatus';
import { startAppFocusTracking } from '@/core/query/queryClient';
import { authService } from '@/features/auth';
import { getAnalyticsConsent } from '@/features/settings';

/**
 * Process-level startup, executed once from index.js BEFORE the React tree mounts.
 * Order matters: crash reporting first so that anything after it is captured.
 */
let started = false;

export function bootstrap(): void {
  if (started) {
    return;
  }
  started = true;

  crashReporter.init();
  installGlobalErrorHandlers();
  runSafely(startIntegrityMonitoring(), 'integrity-monitoring');
  analytics.init({ enabled: getAnalyticsConsent() });

  startNetworkMonitoring();
  startAppFocusTracking();

  authService.install();
  runSafely(authService.restoreSession(), 'restore-session');

  createLogger('app').info('Bootstrap complete');
}
