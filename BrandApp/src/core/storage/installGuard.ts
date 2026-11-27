import { createLogger } from '@/core/monitoring/logger';
import { appLockSecret } from '@/core/security/appLock/appLockSecret';

import { kvStorage, StorageKeys } from './kvStorage';
import { secureStorage } from './secureStorage';

/**
 * iOS keeps Keychain items after an app is uninstalled, so a reinstall would silently
 * resurrect the previous user's session. MMKV lives in the app container and IS removed on
 * uninstall, so a missing marker means "fresh install": clear Keychain items once, then set
 * the marker. Safe to call repeatedly; concurrent callers share one run.
 */
const log = createLogger('install-guard');
let pending: Promise<void> | null = null;

export function clearKeychainOnFreshInstall(): Promise<void> {
  pending ??= (async () => {
    if (kvStorage.getString(StorageKeys.installMarker)) {
      return;
    }
    // Includes the app-lock item: while the lock is on it holds the sealed session.
    await Promise.all([
      secureStorage.clearSession(),
      secureStorage.clearDatabaseKey(),
      appLockSecret.disable(),
    ]);
    kvStorage.setString(StorageKeys.installMarker, new Date().toISOString());
    log.info('Fresh install: cleared credentials left over from a previous install');
  })().catch(error => {
    pending = null; // retry on next call
    throw error;
  });
  return pending;
}

/** Test seam. */
export function resetInstallGuardForTests(): void {
  pending = null;
}
