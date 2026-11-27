import { useEffect } from 'react';
import { AppState } from 'react-native';

import { APP_LOCK_POLICY, shouldLock } from './lockPolicy';
import { useAppLockStore } from './appLockStore';

/**
 * Drives the lock from app lifecycle + inactivity. `active` is false while signed out
 * (nothing to protect). Listeners and the idle timer are always cleaned up.
 */
export function useAppLockLifecycle(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const store = useAppLockStore;

    const subscription = AppState.addEventListener('change', state => {
      const { enabled, backgroundedAt, lastInteractionAt } = store.getState();
      if (!enabled) return;
      const now = Date.now();
      if (state === 'inactive' || state === 'background') {
        // Cover immediately: on return, content must not flash before the lock decision.
        store.getState().setObscured(true);
        if (state === 'background') {
          store.getState().markBackgrounded(now);
        }
      } else if (state === 'active') {
        if (shouldLock({ now, backgroundedAt, lastInteractionAt })) {
          store.getState().lock();
        }
        store.getState().markForegrounded();
        store.getState().setObscured(false);
      }
    });

    const idleTimer = setInterval(() => {
      const { enabled, locked, lastInteractionAt } = store.getState();
      if (
        enabled &&
        !locked &&
        shouldLock({ now: Date.now(), backgroundedAt: null, lastInteractionAt })
      ) {
        store.getState().lock();
      }
    }, APP_LOCK_POLICY.idleCheckIntervalMs);

    return () => {
      subscription.remove();
      clearInterval(idleTimer);
    };
  }, [active]);
}
