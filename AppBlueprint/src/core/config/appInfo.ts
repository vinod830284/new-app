import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

import { env } from './env';

/**
 * Immutable facts about the running binary. Used by force-update checks, crash
 * reporting (release/dist), analytics super-properties and the Settings screen.
 */
export interface AppInfo {
  readonly bundleId: string;
  readonly version: string;
  readonly buildNumber: string;
  /** Sentry/PostHog release identifier: `<bundleId>@<version>+<build>` */
  readonly release: string;
  readonly platform: 'ios' | 'android';
  readonly environment: typeof env.APP_ENV;
}

function readAppInfo(): AppInfo {
  const bundleId = DeviceInfo.getBundleId();
  const version = DeviceInfo.getVersion();
  const buildNumber = DeviceInfo.getBuildNumber();
  return Object.freeze({
    bundleId,
    version,
    buildNumber,
    release: `${bundleId}@${version}+${buildNumber}`,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    environment: env.APP_ENV,
  });
}

export const appInfo: AppInfo = readAppInfo();
