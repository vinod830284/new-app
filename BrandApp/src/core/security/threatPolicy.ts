/**
 * What the app does about each runtime-integrity threat (OWASP MASVS-RESILIENCE).
 *
 *  block   – the device/app cannot be trusted with an account or payment: the app shows a
 *            non-dismissible "device not secure" screen (production builds only, and only while
 *            the remote `security.blockCompromisedDevices` switch is on, so a false-positive
 *            wave can be stopped without a release).
 *  report  – recorded (crash-report breadcrumb + message, analytics) for monitoring and fraud
 *            signals, but the user is not blocked.
 *
 * Developer-environment threats (debugger, simulator, dev mode, ADB) are ignored in __DEV__.
 */
export const THREATS = [
  'privilegedAccess', // root / jailbreak
  'hooks', // Frida, Xposed, Cydia Substrate…
  'appIntegrity', // repackaged / re-signed app
  'debug',
  'simulator',
  'unofficialStore',
  'deviceBinding',
  'deviceID',
  'passcode', // no device lock screen
  'secureHardwareNotAvailable',
  'obfuscationIssues',
  'devMode',
  'systemVPN',
  'malware',
  'adbEnabled',
  'screenshot',
  'screenRecording',
  'multiInstance',
  'timeSpoofing',
  'locationSpoofing',
  'unsecureWifi',
  'automation',
  'bootloader',
] as const;

export type Threat = (typeof THREATS)[number];
export type ThreatResponse = 'block' | 'report';

export const THREAT_POLICY: Record<Threat, ThreatResponse> = {
  privilegedAccess: 'block',
  hooks: 'block',
  appIntegrity: 'block',
  debug: 'block', // a debugger attached to a production build
  automation: 'block', // UI-automation tooling driving a production build
  simulator: 'report',
  unofficialStore: 'report',
  deviceBinding: 'report',
  deviceID: 'report',
  passcode: 'report',
  secureHardwareNotAvailable: 'report',
  obfuscationIssues: 'report',
  devMode: 'report',
  systemVPN: 'report',
  malware: 'report',
  adbEnabled: 'report',
  screenshot: 'report',
  screenRecording: 'report',
  multiInstance: 'report',
  timeSpoofing: 'report',
  locationSpoofing: 'report',
  unsecureWifi: 'report',
  bootloader: 'report',
};

/** Expected on developer machines and CI — never acted on in __DEV__ builds. */
export const DEVELOPMENT_THREATS: ReadonlySet<Threat> = new Set([
  'debug',
  'simulator',
  'devMode',
  'adbEnabled',
  'automation',
  'obfuscationIssues',
  'appIntegrity', // dev builds are signed with the shared debug key
]);

export type IntegrityStatus =
  | { status: 'secure' }
  | { status: 'compromised'; blockingThreats: Threat[] };

export function evaluateIntegrity(
  detected: readonly Threat[],
  options: { isDevBuild: boolean; blockingEnabled: boolean },
): IntegrityStatus {
  if (!options.blockingEnabled) {
    return { status: 'secure' };
  }
  const blockingThreats = detected.filter(
    threat =>
      THREAT_POLICY[threat] === 'block' && !(options.isDevBuild && DEVELOPMENT_THREATS.has(threat)),
  );
  return blockingThreats.length ? { status: 'compromised', blockingThreats } : { status: 'secure' };
}
