import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { StorageKeys, zustandStorage } from '@/core/storage/kvStorage';

/**
 * App-lock state. Only the user's preference (`enabled`) is persisted; the lock status is
 * runtime-only and starts LOCKED on every cold start when the lock is enabled.
 */
interface AppLockState {
  enabled: boolean;
  locked: boolean;
  /** Opaque cover while inactive/backgrounded, so content never flashes before the lock decision. */
  obscured: boolean;
  setObscured: (obscured: boolean) => void;
  backgroundedAt: number | null;
  lastInteractionAt: number;
  setEnabled: (enabled: boolean) => void;
  lock: () => void;
  unlock: () => void;
  markBackgrounded: (at: number) => void;
  markForegrounded: () => void;
  recordInteraction: (at?: number) => void;
}

export const useAppLockStore = create<AppLockState>()(
  persist(
    set => ({
      enabled: false,
      locked: false,
      obscured: false,
      setObscured: obscured => set({ obscured }),
      backgroundedAt: null,
      lastInteractionAt: Date.now(),
      setEnabled: enabled => set({ enabled, locked: false }),
      lock: () => set(state => (state.enabled ? { locked: true } : state)),
      unlock: () => set({ locked: false, lastInteractionAt: Date.now(), backgroundedAt: null }),
      markBackgrounded: at => set({ backgroundedAt: at }),
      markForegrounded: () => set({ backgroundedAt: null }),
      recordInteraction: (at = Date.now()) => set({ lastInteractionAt: at }),
    }),
    {
      name: StorageKeys.appLock,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ enabled: state.enabled }),
      // Cold start with the lock enabled → start locked.
      onRehydrateStorage: () => state => {
        if (state?.enabled) {
          state.lock();
        }
      },
    },
  ),
);
