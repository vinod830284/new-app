import {
  blockScreenCapture,
  setRaspExecutionStateListener,
  setThreatListeners,
  talsecStart,
  type TalsecConfig,
  type ThreatEventActions,
} from 'freerasp-react-native';

import { analytics } from '@/core/analytics/analytics';
import { applicationIdFor, brand } from '@/core/config/brand';
import { env } from '@/core/config/env';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { createLogger } from '@/core/monitoring/logger';

import { useAppLockStore } from './appLock/appLockStore';
import { useSecurityStore } from './securityStore';
import { THREATS, THREAT_POLICY, type Threat } from './threatPolicy';

/**
 * Runtime integrity (RASP) facade. Only this file knows about freeRASP; the rest of the
 * app reads `useSecurityStore` / `useIntegrityStatus`.
 *
 * Privacy note: freeRASP (free tier) sends anonymised threat telemetry to Talsec and emails
 * a weekly report to RASP_WATCHER_EMAIL. This must be disclosed in the privacy policy.
 */
const log = createLogger('integrity');

/** Placeholder only for local dev builds; release builds are gated by check-release-env.js. */
const DEV_PLACEHOLDER_TEAM_ID = 'DEVTEAM000';

export function buildTalsecConfig(): TalsecConfig {
  const applicationId = applicationIdFor(env.APP_ENV);
  const certificateHashes = (env.RASP_ANDROID_CERT_HASHES ?? '')
    .split(',')
    .map(hash => hash.trim())
    .filter(Boolean);
  return {
    androidConfig: { packageName: applicationId, certificateHashes },
    iosConfig: {
      appBundleIds: [applicationId],
      appTeamId: env.RASP_IOS_TEAM_ID ?? DEV_PLACEHOLDER_TEAM_ID,
    },
    watcherMail: env.RASP_WATCHER_EMAIL ?? `security@${brand.webHost}`,
    isProd: !__DEV__,
    killOnBypass: true, // terminate if the listeners are tampered with / removed
  };
}

/** Records a detected threat once per session and reports it. Exported for tests. */
export function handleThreat(threat: Threat): void {
  if (threat === 'timeSpoofing') {
    // A manipulated clock defeats time-based re-locking: lock now (no-op if app lock is off).
    useAppLockStore.getState().lock();
  }
  if (!useSecurityStore.getState().recordThreat(threat)) {
    return;
  }
  const response = THREAT_POLICY[threat];
  // Report-only signals (emulator, VPN, …) are routine monitoring, not warnings.
  (response === 'block' ? log.warn : log.info)('Integrity threat detected', { threat, response });
  crashReporter.captureMessage(
    `Integrity threat: ${threat}`,
    response === 'block' ? 'error' : 'warning',
    {
      tags: { security_threat: threat, security_response: response },
    },
  );
  analytics.track('security_threat_detected', { threat, response });
}

function buildListeners(): ThreatEventActions {
  const listeners: ThreatEventActions = {};
  for (const threat of THREATS) {
    if (threat === 'malware') {
      // Only the fact is reported — never the list of the user's installed apps (PII).
      listeners.malware = () => handleThreat('malware');
    } else {
      listeners[threat] = () => handleThreat(threat);
    }
  }
  return listeners;
}

let started = false;

/** Starts runtime integrity checks. Call once from bootstrap; failures never crash the app. */
export async function startIntegrityMonitoring(): Promise<void> {
  if (started) {
    return;
  }
  started = true;
  try {
    await setThreatListeners(buildListeners());
    // iOS reports `fastChecksFinished` when all checks are done; Android reports
    // `criticalChecksFinished` first. Either one means the startup verdict is in.
    const finished = () => useSecurityStore.getState().markChecksFinished();
    await setRaspExecutionStateListener({
      fastChecksFinished: finished,
      criticalChecksFinished: finished,
    });
    await talsecStart(buildTalsecConfig());
  } catch (error) {
    started = false;
    // Monitoring failure must be visible to us, but must not lock users out.
    useSecurityStore.getState().markMonitoringUnavailable();
    log.error('Failed to start integrity monitoring', error);
  }
}

/** Blocks screenshots / screen recording (FLAG_SECURE on Android, secure layer on iOS). */
export async function setScreenCaptureBlocked(blocked: boolean): Promise<void> {
  try {
    await blockScreenCapture(blocked);
  } catch (error) {
    log.error('Failed to change screen-capture protection', error, { blocked });
  }
}
