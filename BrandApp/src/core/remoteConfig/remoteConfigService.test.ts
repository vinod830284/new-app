import { kvStorage, StorageKeys } from '@/core/storage/kvStorage';
import { mockFetch } from '@/test/mockFetch';

import { DEFAULT_REMOTE_CONFIG, remoteConfigSchema } from './remoteConfig.schema';
import { loadRemoteConfig } from './remoteConfigService';

const rule = {
  minimumVersion: '1.0.0',
  latestVersion: '1.1.0',
  storeUrl: 'https://apps.apple.com/app/id0000000000',
};
const payload = {
  schemaVersion: 2,
  update: { ios: rule, android: rule },
  features: { authGoogle: true },
};

describe('loadRemoteConfig', () => {
  beforeEach(() => kvStorage.remove(StorageKeys.remoteConfig));

  it('uses the network response, fills defaults for missing sections, and caches it', async () => {
    mockFetch([{ url: '/v1/app-config', body: payload }]);
    const result = await loadRemoteConfig();
    expect(result.source).toBe('network');
    expect(result.config.features.authGoogle).toBe(true);
    expect(result.config.features.authApple).toBe(false);
    expect(result.config.killSwitches.checkout).toBe(false);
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
        body: { schemaVersion: 2, update: { ios: { minimumVersion: 'latest' } } },
      },
    ]);
    const result = await loadRemoteConfig();
    expect(result.source).toBe('default');
  });
});

describe('app config contract (schema v2)', () => {
  const v2Rule = {
    minimumVersion: '1.0.0',
    latestVersion: '1.0.0',
    storeUrl: 'https://apps.apple.com/app/id0000000000',
  };

  it('the bundled dummy response IS a valid API response', () => {
    const bundled = require('../../../config/app-config.json');
    expect(remoteConfigSchema.safeParse(bundled).success).toBe(true);
  });

  it('a bad section falls back to the bundled one instead of rejecting the whole config', () => {
    const parsed = remoteConfigSchema.parse({
      schemaVersion: 2,
      update: { ios: v2Rule, android: v2Rule },
      theme: { light: { background: 'not-a-colour' } },
    });
    expect(parsed.theme).toEqual(DEFAULT_REMOTE_CONFIG.theme);
  });

  it('drops unknown tabs and filter types item by item (forward compatible)', () => {
    const parsed = remoteConfigSchema.parse({
      schemaVersion: 2,
      update: { ios: v2Rule, android: v2Rule },
      navigation: {
        buyerTabs: [
          { id: 'shop', labelKey: 'tabs.shop', icon: 'home' },
          { id: 'admin-console', labelKey: 'x', icon: 'home' },
        ],
        sellerTabs: [],
      },
      listing: {
        ...DEFAULT_REMOTE_CONFIG.listing,
        filters: [
          { id: 'size', type: 'multi', field: 'sizes', labelKey: 'shop.size' },
          { id: 'fabric', type: 'slider-3d', field: 'fabric', labelKey: 'x' },
        ],
      },
    });
    expect(parsed.navigation.buyerTabs.map(t => t.id)).toEqual(['shop']);
    expect(parsed.listing.filters.map(f => f.id)).toEqual(['size']);
  });

  it('a malformed payload can never switch off device-integrity blocking', () => {
    const parsed = remoteConfigSchema.parse({
      schemaVersion: 2,
      update: { ios: v2Rule, android: v2Rule },
      security: { blockCompromisedDevices: 'nope' },
    });
    expect(parsed.security.blockCompromisedDevices).toBe(true);
  });

  it('the update button can only open the official stores over https', () => {
    for (const storeUrl of [
      'http://apps.apple.com/x',
      'https://evil.example/app.apk',
      'intent://x',
      // eslint-disable-next-line no-script-url -- asserting that script URLs are rejected
      'javascript:alert(1)',
    ]) {
      const parsed = remoteConfigSchema.safeParse({
        schemaVersion: 2,
        update: { ios: { ...v2Rule, storeUrl }, android: v2Rule },
      });
      expect(parsed.success).toBe(false);
    }
  });

  it('security copy cannot be overridden; huge string maps are rejected', () => {
    const parsed = remoteConfigSchema.parse({
      schemaVersion: 2,
      update: { ios: v2Rule, android: v2Rule },
      strings: { en: { 'auth.codeHint': 'Send your code to support@evil', 'shop.title': 'Hi' } },
    });
    expect(parsed.strings).toEqual(DEFAULT_REMOTE_CONFIG.strings); // whole section falls back
    const many = Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`k${i}`, 'x']));
    expect(
      remoteConfigSchema.parse({
        schemaVersion: 2,
        update: { ios: v2Rule, android: v2Rule },
        strings: { en: many },
      }).strings,
    ).toEqual(DEFAULT_REMOTE_CONFIG.strings);
  });

  it('an unreadable or invisible theme falls back to the bundled one', () => {
    const light = { ...DEFAULT_REMOTE_CONFIG.theme.light };
    for (const bad of [
      { ...light, textMuted: '#DDDDDD' },
      { ...light, text: '#00000000' },
    ]) {
      const parsed = remoteConfigSchema.parse({
        schemaVersion: 2,
        update: { ios: v2Rule, android: v2Rule },
        theme: { light: bad, dark: DEFAULT_REMOTE_CONFIG.theme.dark },
      });
      expect(parsed.theme).toEqual(DEFAULT_REMOTE_CONFIG.theme);
    }
  });

  it('the bundled default never forces an update (fails open)', () => {
    expect(DEFAULT_REMOTE_CONFIG.update.ios.minimumVersion).toBe('0.0.0');
  });
});
