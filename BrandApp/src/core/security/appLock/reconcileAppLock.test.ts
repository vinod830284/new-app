import { appLockSecret } from './appLockSecret';
import { useAppLockStore } from './appLockStore';
import { reconcileAppLock } from './reconcileAppLock';

describe('reconcileAppLock', () => {
  beforeEach(async () => {
    await appLockSecret.disable();
    useAppLockStore.setState({ enabled: false, locked: false });
  });

  it('starts locked when the Keychain item exists, even if the MMKV flag was tampered to "off"', async () => {
    await appLockSecret.enable({ title: 'enable', cancel: 'Cancel' }, 'sealed-session');
    useAppLockStore.setState({ enabled: false, locked: false }); // attacker edited the plain file

    await reconcileAppLock();

    expect(useAppLockStore.getState()).toMatchObject({ enabled: true, locked: true });
  });

  it('leaves an unlocked, disabled app alone when no lock was ever set up', async () => {
    await reconcileAppLock();
    expect(useAppLockStore.getState()).toMatchObject({ enabled: false, locked: false });
  });
});
