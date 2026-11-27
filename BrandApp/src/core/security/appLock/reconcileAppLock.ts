import { appLockSecret } from './appLockSecret';
import { useAppLockStore } from './appLockStore';

/**
 * The persisted `enabled` flag lives in plain MMKV, which an attacker with file access could edit.
 * The Keychain/Keystore item is the source of truth: if it exists, the lock is on and the app starts
 * locked. (If the flag says enabled but the item is gone, unlocking reports `invalidated`, which
 * leads to sign-out.)
 */
export async function reconcileAppLock(): Promise<void> {
  if (await appLockSecret.exists()) {
    const store = useAppLockStore.getState();
    if (!store.enabled) {
      store.setEnabled(true);
    }
    useAppLockStore.getState().lock();
  }
}
