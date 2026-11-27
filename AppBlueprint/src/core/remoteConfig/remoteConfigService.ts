import { configClient } from '@/core/network/clients';
import type { HttpClient } from '@/core/network/httpClient';
import { createLogger } from '@/core/monitoring/logger';
import { kvStorage, StorageKeys } from '@/core/storage/kvStorage';

import {
  DEFAULT_REMOTE_CONFIG,
  remoteConfigSchema,
  type RemoteConfig,
} from './remoteConfig.schema';

const log = createLogger('remote-config');

export type RemoteConfigSource = 'network' | 'cache' | 'default';

export interface RemoteConfigResult {
  config: RemoteConfig;
  source: RemoteConfigSource;
}

/**
 * Resolution order: network → last-known-good cache → bundled defaults.
 * A successful network response is cached so the next offline launch still
 * enforces the latest minimum version and kill switches.
 */
export async function loadRemoteConfig(
  options: { signal?: AbortSignal; client?: HttpClient } = {},
): Promise<RemoteConfigResult> {
  const client = options.client ?? configClient;
  try {
    const config = await client.request('/v1/app-config', {
      schema: remoteConfigSchema,
      signal: options.signal,
    });
    kvStorage.setJson(StorageKeys.remoteConfig, config);
    return { config, source: 'network' };
  } catch (error) {
    const cached = kvStorage.getJson(StorageKeys.remoteConfig, remoteConfigSchema);
    if (cached) {
      log.warn('Using cached remote config', { reason: String(error) });
      return { config: cached, source: 'cache' };
    }
    log.warn('Using bundled default remote config', { reason: String(error) });
    return { config: DEFAULT_REMOTE_CONFIG, source: 'default' };
  }
}
