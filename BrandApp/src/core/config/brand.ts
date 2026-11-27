import { z } from 'zod';

import { env, type AppEnvironment } from './env';

// The brand lives in ONE file at the repo root. Android Gradle reads the same file;
// iOS is synced by `npm run brand:apply`. Nothing else may hard-code the brand
// (enforced by src/core/config/brand.test.ts).
import rawBrand from '../../../brand.config.json';

export const brandSchema = z.object({
  displayName: z.string().min(1),
  shortName: z.string().min(1),
  legalName: z.string().min(1),
  tagline: z.string(),
  applicationId: z
    .string()
    .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, 'must be a reverse-DNS id'),
  urlScheme: z.string().regex(/^[a-z][a-z0-9+.-]*$/, 'must be a lowercase URL scheme'),
  webHost: z.string().min(1),
  supportEmail: z.email(),
  // Colours are part of the app config (`theme` in config/app-config.json), not the brand identity.
  stores: z.object({ ios: z.url(), android: z.url() }),
});

export type Brand = z.infer<typeof brandSchema>;

export const brand: Brand = brandSchema.parse(rawBrand);

/**
 * Per-environment identity, so dev/QA/staging builds can sit next to production on
 * one device without fighting over links. MUST match android/app/build.gradle and
 * scripts/apply-brand.js (which derive the same values from brand.config.json).
 */
const ENVIRONMENT_SUFFIX: Record<AppEnvironment, string> = {
  development: 'dev',
  qa: 'qa',
  staging: 'staging',
  production: '',
};

/** dev.<host>, qa.<host>, staging.<host>, <host> */
export function deepLinkHostFor(environment: AppEnvironment): string {
  const suffix = ENVIRONMENT_SUFFIX[environment];
  return suffix ? `${suffix}.${brand.webHost}` : brand.webHost;
}

/** <scheme>-dev://, <scheme>-qa://, <scheme>-staging://, <scheme>:// */
export function appSchemeFor(environment: AppEnvironment): string {
  const suffix = ENVIRONMENT_SUFFIX[environment];
  return `${brand.urlScheme}${suffix ? `-${suffix}` : ''}://`;
}

/** <id>.dev, <id>.qa, <id>.staging, <id> — matches the Android flavors and iOS configurations. */
export function applicationIdFor(environment: AppEnvironment): string {
  const suffix = ENVIRONMENT_SUFFIX[environment];
  return suffix ? `${brand.applicationId}.${suffix}` : brand.applicationId;
}

export const deepLinkHost = deepLinkHostFor(env.APP_ENV);
export const appScheme = appSchemeFor(env.APP_ENV);
