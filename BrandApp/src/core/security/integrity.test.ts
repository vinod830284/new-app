import * as Sentry from '@sentry/react-native';
import * as FreeRasp from 'freerasp-react-native';

import { crashReporter } from '@/core/monitoring/crashReporter';

import { useAppLockStore } from './appLock/appLockStore';
import { buildTalsecConfig, startIntegrityMonitoring } from './integrity';
import { useSecurityStore } from './securityStore';
import { THREATS } from './threatPolicy';

const rasp = FreeRasp as unknown as typeof FreeRasp & {
  __state: {
    listeners: Record<string, (...args: unknown[]) => void>;
    executionState?: Record<string, () => void>;
  };
};

describe('integrity monitoring', () => {
  beforeAll(async () => {
    crashReporter.init();
    await startIntegrityMonitoring();
  });
  beforeEach(() => {
    useSecurityStore.getState().reset();
    jest.mocked(Sentry.captureMessage).mockClear();
  });

  it('configures freeRASP for this exact build (env-specific id, cert hash, prod flag)', () => {
    const config = buildTalsecConfig();
    expect(config.androidConfig?.packageName).toMatch(/\.dev$/);
    expect(config.iosConfig?.appBundleIds).toEqual([config.androidConfig?.packageName]);
    expect(config.isProd).toBe(false); // __DEV__ in Jest
    expect(config.killOnBypass).toBe(true);
    expect(FreeRasp.talsecStart).toHaveBeenCalledWith(config);
  });

  it('marks the startup checks finished (gates checkout, security review R5)', () => {
    expect(useSecurityStore.getState().checksFinished).toBe(false);
    rasp.__state.executionState?.fastChecksFinished?.();
    expect(useSecurityStore.getState().checksFinished).toBe(true);
    useSecurityStore.getState().reset();
    rasp.__state.executionState?.criticalChecksFinished?.(); // Android reports this first
    expect(useSecurityStore.getState().checksFinished).toBe(true);
  });

  it('listens to every threat in the policy', () => {
    expect(Object.keys(rasp.__state.listeners).sort()).toEqual([...THREATS].sort());
  });

  it('records each threat once per session and reports it once', () => {
    rasp.__state.listeners.privilegedAccess?.();
    rasp.__state.listeners.privilegedAccess?.();
    expect(useSecurityStore.getState().detected).toEqual(['privilegedAccess']);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      'Integrity threat: privilegedAccess',
      expect.objectContaining({
        level: 'error',
        tags: expect.objectContaining({ security_response: 'block' }),
      }),
    );
  });

  it('locks the app immediately when the device clock is being manipulated', () => {
    useAppLockStore.setState({ enabled: true, locked: false });
    rasp.__state.listeners.timeSpoofing?.();
    expect(useAppLockStore.getState().locked).toBe(true);
  });

  it("never forwards the user's installed-app list from malware detection", () => {
    rasp.__state.listeners.malware?.([
      { packageInfo: { packageName: 'com.private.app' }, reasons: ['x'] },
    ]);
    expect(JSON.stringify(jest.mocked(Sentry.captureMessage).mock.calls)).not.toContain(
      'com.private.app',
    );
    expect(useSecurityStore.getState().detected).toEqual(['malware']);
  });
});
