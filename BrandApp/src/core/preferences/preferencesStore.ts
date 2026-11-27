import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { StorageKeys, zustandStorage } from '@/core/storage/kvStorage';

import { defaultPreferences, readDevice } from './deviceDefaults';
import { preferencesSchema, type Preferences } from './preferences.schema';

/**
 * Persisted regional preferences. Hydration VALIDATES what was stored: anything invalid or from an
 * older schema falls back field-by-field to device defaults, so bad data can never break formatting.
 */
interface PreferencesState {
  preferences: Preferences;
  update: (changes: Partial<Preferences>) => void;
  /** Replace everything (e.g. with the profile from the backend). Invalid input is rejected. */
  replace: (next: unknown) => boolean;
  resetToDeviceDefaults: () => void;
}

export function sanitizePreferences(stored: unknown, defaults: Preferences): Preferences {
  const candidate = {
    ...defaults,
    ...(typeof stored === 'object' && stored !== null ? stored : {}),
  };
  const parsed = preferencesSchema.safeParse(candidate);
  if (parsed.success) {
    return parsed.data;
  }
  // Keep every individually valid field; reset only the broken ones.
  const result: Record<string, unknown> = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Preferences)[]) {
    const field = preferencesSchema.shape[key].safeParse(
      (candidate as Record<string, unknown>)[key],
    );
    if (field.success) {
      result[key] = field.data;
    }
  }
  return preferencesSchema.parse(result);
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      preferences: defaultPreferences(readDevice()),
      update: changes =>
        set({
          preferences: sanitizePreferences({ ...get().preferences, ...changes }, get().preferences),
        }),
      replace: next => {
        const parsed = preferencesSchema.safeParse(next);
        if (!parsed.success) return false;
        set({ preferences: parsed.data });
        return true;
      },
      resetToDeviceDefaults: () => set({ preferences: defaultPreferences(readDevice()) }),
    }),
    {
      name: StorageKeys.regionalPreferences,
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ preferences: state.preferences }),
      merge: (persisted, current) => ({
        ...current,
        preferences: sanitizePreferences(
          (persisted as { preferences?: unknown } | undefined)?.preferences,
          current.preferences,
        ),
      }),
    },
  ),
);

export const usePreferences = (): Preferences => usePreferencesStore(state => state.preferences);
