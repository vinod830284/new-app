import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { analytics } from '@/core/analytics/analytics';
import { StorageKeys, zustandStorage } from '@/core/storage/kvStorage';

/**
 * Persisted privacy choices (analytics consent). Regional preferences live in core/preferences. MMKV is synchronous, so the store is
 * hydrated before the first render (no flash of default values).
 */
interface PrivacyState {
  analyticsEnabled: boolean;
  setAnalyticsEnabled: (enabled: boolean) => void;
}

export const usePrivacyStore = create<PrivacyState>()(
  persist(
    set => ({
      analyticsEnabled: true,
      setAnalyticsEnabled: enabled => {
        set({ analyticsEnabled: enabled });
        analytics.setEnabled(enabled);
      },
    }),
    {
      name: StorageKeys.preferences,
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ analyticsEnabled: state.analyticsEnabled }),
    },
  ),
);

export const getAnalyticsConsent = (): boolean => usePrivacyStore.getState().analyticsEnabled;
