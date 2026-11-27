import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { StorageKeys, zustandStorage } from '@/core/storage/kvStorage';

export const MAX_RECENT_SEARCHES = 10;
const MAX_QUERY_LENGTH = 100;

/** Newest first, no duplicates (case-insensitive), at most 10; too short or empty queries are ignored. */
export function pushRecentSearch(list: readonly string[], query: string): string[] {
  const text = query.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY_LENGTH);
  if (text.length < 2) return [...list];
  const rest = list.filter(item => item.toLowerCase() !== text.toLowerCase());
  return [text, ...rest].slice(0, MAX_RECENT_SEARCHES);
}

export function removeRecentSearch(list: readonly string[], query: string): string[] {
  return list.filter(item => item !== query);
}

/**
 * The shopper's last searches, on this device only (MMKV, like the other non-sensitive preferences;
 * hydrated synchronously before the first render). Not synced and never sent to analytics.
 */
interface RecentSearchState {
  searches: string[];
  add: (query: string) => void;
  remove: (query: string) => void;
  clear: () => void;
}

export const useRecentSearches = create<RecentSearchState>()(
  persist(
    set => ({
      searches: [],
      add: query => set(s => ({ searches: pushRecentSearch(s.searches, query) })),
      remove: query => set(s => ({ searches: removeRecentSearch(s.searches, query) })),
      clear: () => set({ searches: [] }),
    }),
    {
      name: StorageKeys.recentSearches,
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: state => ({ searches: state.searches }),
      // Stored data is untrusted: keep only strings, capped.
      merge: (persisted, current) => {
        const stored = (persisted as { searches?: unknown } | undefined)?.searches;
        const searches = Array.isArray(stored)
          ? stored
              .filter((item): item is string => typeof item === 'string')
              .slice(0, MAX_RECENT_SEARCHES)
          : [];
        return { ...current, searches };
      },
    },
  ),
);
