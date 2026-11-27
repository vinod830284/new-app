import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { StorageKeys, zustandStorage } from '@/core/storage/kvStorage';

export const MAX_RECENTLY_VIEWED = 20;

/** Newest first, no duplicates, at most 20. */
export function pushViewed(ids: readonly string[], id: string): string[] {
  return [id, ...ids.filter(existing => existing !== id)].slice(0, MAX_RECENTLY_VIEWED);
}

/**
 * Device list + server list → one list. The device's own views come first (it knows what was opened
 * most recently here), then server-only ids (opened on another device), capped at 20.
 */
export function mergeRecentlyViewed(local: readonly string[], server: readonly string[]): string[] {
  return [...new Set([...local, ...server])].slice(0, MAX_RECENTLY_VIEWED);
}

/**
 * Products opened on this device (works signed out). Signed in, views are also POSTed to the server
 * and the server list is merged in on sign-in / app start (see useRecentlyViewedSync).
 */
interface RecentlyViewedState {
  ids: string[];
  /** The account whose list this is (set by the sync); null = made signed out / never synced. */
  owner: string | null;
  record: (id: string) => void;
  replace: (ids: readonly string[], owner: string | null) => void;
}

export const useRecentlyViewedStore = create<RecentlyViewedState>()(
  persist(
    set => ({
      ids: [],
      owner: null,
      record: id => set(s => ({ ids: pushViewed(s.ids, id) })),
      replace: (ids, owner) => set({ ids: [...ids].slice(0, MAX_RECENTLY_VIEWED), owner }),
    }),
    {
      name: StorageKeys.recentlyViewed,
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ ids: state.ids, owner: state.owner }),
      merge: (persisted, current) => {
        const data = persisted as { ids?: unknown; owner?: unknown } | undefined;
        const stored = data?.ids;
        const owner = typeof data?.owner === 'string' ? data.owner : null;
        const ids = Array.isArray(stored)
          ? stored
              .filter((item): item is string => typeof item === 'string' && item.length <= 64)
              .slice(0, MAX_RECENTLY_VIEWED)
          : [];
        return { ...current, ids, owner };
      },
    },
  ),
);
