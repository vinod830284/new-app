import { useQuery } from '@tanstack/react-query';

import { kvStorage, StorageKeys } from '@/core/storage/kvStorage';

import { loadRemoteConfig, type RemoteConfigResult } from './remoteConfigService';
import { remoteConfigSchema, type FeatureFlag, type KillSwitch } from './remoteConfig.schema';

export const remoteConfigQueryKey = ['remote-config'] as const;

function readCachedConfig(): RemoteConfigResult | undefined {
  const cached = kvStorage.getJson(StorageKeys.remoteConfig, remoteConfigSchema);
  return cached ? { config: cached, source: 'cache' } : undefined;
}

/**
 * Remote config is server state: cached, deduplicated and re-fetched when the app
 * returns to the foreground, so a force update or kill switch applies to
 * long-running sessions too — not only on cold start.
 */
export function useRemoteConfig() {
  return useQuery({
    queryKey: remoteConfigQueryKey,
    queryFn: ({ signal }) => loadRemoteConfig({ signal }),
    // Last-known-good config is applied synchronously on launch (offline-safe force
    // update), and immediately refreshed from the network because it is marked stale.
    initialData: readCachedConfig,
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60_000,
    // loadRemoteConfig never rejects (it falls back), so retries are pointless.
    retry: false,
  });
}

export function useFeatureFlag(flag: FeatureFlag): boolean {
  const { data } = useRemoteConfig();
  return data?.config.features[flag] ?? false;
}

/** true when the backend has disabled the feature. */
export function useKillSwitch(name: KillSwitch): boolean {
  const { data } = useRemoteConfig();
  return data?.config.killSwitches[name] ?? false;
}
