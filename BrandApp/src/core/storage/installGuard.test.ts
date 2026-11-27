import { appLockSecret } from '@/core/security/appLock/appLockSecret';

import { clearKeychainOnFreshInstall, resetInstallGuardForTests } from './installGuard';
import { kvStorage, StorageKeys } from './kvStorage';
import { secureStorage } from './secureStorage';

describe('clearKeychainOnFreshInstall', () => {
  beforeEach(() => {
    kvStorage.remove(StorageKeys.installMarker);
    resetInstallGuardForTests();
  });

  it('wipes credentials left in the Keychain by a previous install (iOS keeps them after uninstall)', async () => {
    await secureStorage.saveSession({ accessToken: 'old-a', refreshToken: 'old-r' });
    const { key: oldKey } = await secureStorage.getOrCreateDatabaseKey();

    await clearKeychainOnFreshInstall();

    await expect(secureStorage.readSession()).resolves.toBeNull();
    const { key: newKey, created } = await secureStorage.getOrCreateDatabaseKey();
    expect(created).toBe(true);
    expect(newKey).not.toBe(oldKey);
    expect(kvStorage.getString(StorageKeys.installMarker)).toBeDefined();
  });

  it('also removes the app-lock item, which holds the sealed session while the lock is on', async () => {
    await appLockSecret.enable({ title: 't', cancel: 'c' }, 'sealed-session');
    await expect(appLockSecret.exists()).resolves.toBe(true);

    await clearKeychainOnFreshInstall();

    await expect(appLockSecret.exists()).resolves.toBe(false);
  });

  it('does nothing on later launches', async () => {
    await clearKeychainOnFreshInstall();
    await secureStorage.saveSession({ accessToken: 'a', refreshToken: 'r' });
    resetInstallGuardForTests(); // simulate next app launch (marker persisted in MMKV)

    await clearKeychainOnFreshInstall();

    await expect(secureStorage.readSession()).resolves.toEqual({
      accessToken: 'a',
      refreshToken: 'r',
    });
  });
});
