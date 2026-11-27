import { kvStorage, StorageKeys } from '@/core/storage/kvStorage';
import { mockFetch } from '@/test/mockFetch';

import { DEFAULT_REMOTE_CONFIG } from './remoteConfig.schema';
import { loadRemoteConfig } from './remoteConfigService';

const rule = { minimumVersion: '1.0.0', latestVersion: '1.1.0', storeUrl: 'https://store.test' };
const payload = {
  schemaVersion: 1,
  update: { ios: rule, android: rule },
  features: { productSearch: true },
};

describe('loadRemoteConfig', () => {
  beforeEach(() => kvStorage.remove(StorageKeys.remoteConfig));

  it('uses the network response, fills defaults for missing sections, and caches it', async () => {
    mockFetch([{ url: '/v1/app-config', body: payload }]);
    const result = await loadRemoteConfig();
    expect(result.source).toBe('network');
    expect(result.config.features.productSearch).toBe(true);
    expect(result.config.killSwitches.productDetail).toBe(false);
    expect(kvStorage.getString(StorageKeys.remoteConfig)).toBeDefined();
  });

  it('falls back to the last-known-good cache when the request fails', async () => {
    mockFetch([{ url: '/v1/app-config', body: payload }]);
    await loadRemoteConfig();
    mockFetch([{ url: '/v1/app-config', status: 503 }]);
    const result = await loadRemoteConfig();
    expect(result.source).toBe('cache');
    expect(result.config.update.ios.latestVersion).toBe('1.1.0');
  });

  it('falls back to bundled defaults when nothing is cached', async () => {
    mockFetch([]);
    await expect(loadRemoteConfig()).resolves.toEqual({
      config: DEFAULT_REMOTE_CONFIG,
      source: 'default',
    });
  });

  it('rejects malformed payloads instead of trusting them', async () => {
    mockFetch([
      {
        url: '/v1/app-config',
        body: { schemaVersion: 1, update: { ios: { minimumVersion: 'latest' } } },
      },
    ]);
    const result = await loadRemoteConfig();
    expect(result.source).toBe('default');
  });
});
