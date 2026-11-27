import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';
import type { z } from 'zod';

/**
 * Fast synchronous key-value storage for NON-SENSITIVE data only
 * (preferences, last-known-good remote config, cache metadata).
 *
 * Credentials and tokens belong in secureStorage (Keychain / Android Keystore).
 */
const mmkv = createMMKV({ id: 'app.kv' });

export const StorageKeys = {
  preferences: 'preferences.v1',
  remoteConfig: 'remote-config.v1',
  installMarker: 'install-marker.v1',
  appLock: 'app-lock.v1',
  regionalPreferences: 'regional-preferences.v1',
  recentSearches: 'recent-searches.v1',
  recentlyViewed: 'recently-viewed.v1',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];

export const kvStorage = {
  getString(key: StorageKey): string | undefined {
    return mmkv.getString(key);
  },
  setString(key: StorageKey, value: string): void {
    mmkv.set(key, value);
  },
  /** Reads JSON and validates it; corrupted or outdated data is discarded, not trusted. */
  getJson<T>(key: StorageKey, schema: z.ZodType<T>): T | undefined {
    const raw = mmkv.getString(key);
    if (raw === undefined) {
      return undefined;
    }
    try {
      const parsed = schema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return parsed.data;
      }
    } catch {
      // fall through — invalid JSON is treated like a cache miss
    }
    mmkv.remove(key);
    return undefined;
  },
  setJson(key: StorageKey, value: unknown): void {
    mmkv.set(key, JSON.stringify(value));
  },
  remove(key: StorageKey): void {
    mmkv.remove(key);
  },
};

/** Adapter for zustand's `persist` middleware. */
export const zustandStorage: StateStorage = {
  getItem: name => mmkv.getString(name) ?? null,
  setItem: (name, value) => mmkv.set(name, value),
  removeItem: name => {
    mmkv.remove(name);
  },
};
