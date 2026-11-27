import { z } from 'zod';

/**
 * Contract for the backend-controlled app configuration
 * (GET {CONFIG_API_URL}/v1/app-config). See mock-server/app-config.json.
 *
 * Unknown flags are tolerated (forward compatibility); missing ones fall back to
 * DEFAULT_REMOTE_CONFIG, so older backends never break newer apps.
 */
const semver = z.string().regex(/^\d+\.\d+\.\d+$/, 'must be MAJOR.MINOR.PATCH');

export const platformUpdateRuleSchema = z.object({
  minimumVersion: semver,
  latestVersion: semver,
  storeUrl: z.url(),
});

export const remoteConfigSchema = z.object({
  schemaVersion: z.literal(1),
  update: z.object({
    ios: platformUpdateRuleSchema,
    android: platformUpdateRuleSchema,
    message: z.string().optional(),
  }),
  features: z
    .object({
      productSearch: z.boolean().default(false),
    })
    .default({ productSearch: false }),
  killSwitches: z
    .object({
      productDetail: z.boolean().default(false),
    })
    .default({ productDetail: false }),
});

export type RemoteConfig = z.infer<typeof remoteConfigSchema>;
export type PlatformUpdateRule = z.infer<typeof platformUpdateRuleSchema>;
export type FeatureFlag = keyof RemoteConfig['features'];
export type KillSwitch = keyof RemoteConfig['killSwitches'];

/**
 * Bundled fallback used only when there is no network AND no cached config
 * (e.g. very first launch offline). It never forces an update — failing open
 * keeps the app usable; the next successful fetch re-applies the real rules.
 */
export const DEFAULT_REMOTE_CONFIG: RemoteConfig = {
  schemaVersion: 1,
  update: {
    ios: { minimumVersion: '0.0.0', latestVersion: '0.0.0', storeUrl: 'https://apps.apple.com' },
    android: {
      minimumVersion: '0.0.0',
      latestVersion: '0.0.0',
      storeUrl: 'https://play.google.com/store',
    },
  },
  features: { productSearch: false },
  killSwitches: { productDetail: false },
};
