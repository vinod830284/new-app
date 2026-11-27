import { z } from 'zod';

import { brand } from '@/core/config/brand';
import { contrastRatio } from '@/shared/theme/contrast';

import bundledJson from '../../../config/app-config.json';

/**
 * Contract for the backend-controlled app configuration: GET {CONFIG_API_URL}/v1/app-config.
 *
 * ONE response drives: update rules, feature flags, kill switches, security switches, the theme,
 * UI copy (string overrides), splash, auth settings, tab navigation (with required permissions) and
 * the listing screen (layout, sort options, filter definitions, colour swatches).
 *
 * `config/app-config.json` is BOTH the dummy API response (served by mock-server) and the bundled
 * offline default, so the shape the app is built against is exactly the backend's.
 *
 * Robustness rules:
 *  - Missing sections fall back to the bundled file (older backends never break newer apps).
 *  - Invalid sections fall back too (`.catch`), so one bad field can't take the app down.
 *  - Lists are filtered item by item: unknown tab ids or filter types are dropped (a newer backend
 *    can add items an older app doesn't know without breaking it).
 *  - Nothing here can create routes or run code: tab ids map to a fixed screen registry, filter
 *    fields to fixed query parameters.
 */
/** Translation namespaces the config may NOT override. */
export const PROTECTED_STRING_PREFIXES = ['auth.', 'security.', 'errors.', 'orderErrors.'];

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, 'must be MAJOR.MINOR.PATCH');
const hexColor = z.string().regex(/^#([0-9a-f]{6}|[0-9a-f]{8})$/i, 'must be #RRGGBB or #RRGGBBAA');
/** Opaque colours only (an alpha of 00 could make text invisible); the overlay may be translucent. */
const opaqueColor = z.string().regex(/^#[0-9a-f]{6}$/i, 'must be #RRGGBB');
const textKey = z.string().min(1).max(100);

/**
 * The force-update button opens this URL: only the official stores are allowed, over https
 * (a config could otherwise send every user to a fake "download the new APK" page).
 */
const STORE_HOSTS = ['apps.apple.com', 'itunes.apple.com', 'play.google.com'];
const storeUrl = z.url().refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && STORE_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}, 'must be an https App Store / Google Play link');

export const platformUpdateRuleSchema = z.object({
  minimumVersion: semver,
  latestVersion: semver,
  storeUrl,
});

export const colorSchemeSchema = z
  .object({
    background: opaqueColor,
    surface: opaqueColor,
    surfaceAlt: opaqueColor,
    border: opaqueColor,
    text: opaqueColor,
    textMuted: opaqueColor,
    primary: opaqueColor,
    onPrimary: opaqueColor,
    danger: opaqueColor,
    warning: opaqueColor,
    overlay: hexColor,
    /** Soft colour fields behind every screen; what the glass surfaces refract. Never under text alone. */
    ambient1: opaqueColor,
    ambient2: opaqueColor,
    ambient3: opaqueColor,
  })
  // Readability is not optional: a scheme that fails WCAG AA for text is rejected (bundled fallback).
  .refine(
    c =>
      [c.background, c.surface, c.surfaceAlt].every(
        bg => contrastRatio(c.text, bg) >= 4.5 && contrastRatio(c.textMuted, bg) >= 4.5,
      ) && contrastRatio(c.onPrimary, c.primary) >= 4.5,
    'text contrast below WCAG AA',
  );

/** Screens a tab can show. The server chooses order, labels and visibility, never new screens. */
export const TAB_IDS = [
  'shop',
  'wishlist',
  'bag',
  'account',
  'sellerDashboard',
  'sellerProducts',
  'sellerOrders',
] as const;
export const ICON_NAMES = ['home', 'heart', 'user', 'grid', 'search', 'bag', 'list'] as const;

const tabSchema = z.object({
  id: z.enum(TAB_IDS),
  labelKey: textKey,
  icon: z.enum(ICON_NAMES).catch('grid'),
  /** The tab exists only for users who have this permission (from the user API). */
  permission: z.string().min(1).max(64).optional(),
});

export const PRODUCT_SORTS = [
  'relevance',
  'popular',
  'newest',
  'price_asc',
  'price_desc',
  'discount',
] as const;

const priceBucketSchema = z.object({
  id: z.string().min(1).max(32),
  minMinor: z.number().int().nonnegative().optional(),
  maxMinor: z.number().int().nonnegative().optional(),
});

/** Filter definitions. `field` names the query parameter; `type` picks the renderer. */
const filterSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string().min(1).max(32),
    type: z.literal('multi'),
    field: z.enum(['sizes', 'colours', 'brands']),
    labelKey: textKey,
  }),
  z.object({
    id: z.string().min(1).max(32),
    type: z.literal('swatch'),
    field: z.literal('colours'),
    labelKey: textKey,
  }),
  z.object({
    id: z.string().min(1).max(32),
    type: z.literal('buckets'),
    field: z.literal('price'),
    labelKey: textKey,
    buckets: z.array(priceBucketSchema).min(1).max(12),
  }),
  /** "4★ & above" chips (the options and counts come from the facets). */
  z.object({
    id: z.string().min(1).max(32),
    type: z.literal('rating'),
    field: z.literal('minRating'),
    labelKey: textKey,
  }),
  /** "In stock only" switch. */
  z.object({
    id: z.string().min(1).max(32),
    type: z.literal('toggle'),
    field: z.literal('inStock'),
    labelKey: textKey,
  }),
]);

/** Keeps the valid items of a list and drops the rest (forward compatibility). */
function lenientArray<T extends z.ZodType>(item: T, max: number) {
  return z
    .array(z.unknown())
    .max(max)
    .transform(items =>
      items.flatMap(raw => {
        const parsed = item.safeParse(raw);
        return parsed.success ? [parsed.data as z.infer<T>] : [];
      }),
    );
}

/** Home images (banners, category tiles): https on the image CDN only (dummy-data CDN for now). */
const HOME_IMAGE_HOSTS = ['picsum.photos', 'fastly.picsum.photos'];
const isHomeImage = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && HOME_IMAGE_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
};
const homeImageUrl = z
  .string()
  .max(300)
  .refine(isHomeImage, 'must be an https image on an allowed host');
/** A product query a home block opens (same fields as the shop filters). */
const homeQuerySchema = z.object({
  categoryId: z.string().min(1).max(100).optional(),
  minPriceMinor: z.number().int().min(0).optional(),
  maxPriceMinor: z.number().int().min(0).optional(),
  sort: z.enum(PRODUCT_SORTS).optional(),
});
export type HomeQuery = z.infer<typeof homeQuerySchema>;

const sectionSchemas = {
  update: z.object({
    ios: platformUpdateRuleSchema,
    android: platformUpdateRuleSchema,
    message: z.string().max(500).optional(),
  }),
  /** Hidden-until-enabled capabilities (e.g. extra sign-in methods). */
  features: z.object({
    authGoogle: z.boolean().default(false),
    authApple: z.boolean().default(false),
  }),
  /** true = feature disabled remotely without a new release. */
  killSwitches: z.object({
    checkout: z.boolean().default(false),
    sellerOnboarding: z.boolean().default(false),
  }),
  /** Remote controls for runtime-integrity enforcement (stop a false-positive wave without a release). */
  security: z.object({
    blockCompromisedDevices: z.boolean().default(true),
  }),
  theme: z.object({ light: colorSchemeSchema, dark: colorSchemeSchema }),
  /** UI copy overrides per language: flat translation key → text. Bundled translations are the fallback. */
  strings: z
    .record(
      z.string().regex(/^[a-z]{2}$/),
      z
        .record(
          // Security copy (sign-in, codes, device security) can't be rewritten remotely (phishing).
          z
            .string()
            .regex(/^[\w.-]{1,100}$/)
            .refine(key => !PROTECTED_STRING_PREFIXES.some(prefix => key.startsWith(prefix))),
          z.string().max(500),
        )
        .refine(entries => Object.keys(entries).length <= 1000, 'too many strings'),
    )
    .refine(languages => Object.keys(languages).length <= 10, 'too many languages'),
  splash: z.object({ minDurationMs: z.number().int().min(0).max(5000) }),
  /** Sign-in UI. OTP length and resend timing come from each OTP challenge (the server decides). */
  auth: z.object({
    countries: z
      .array(
        z.object({
          iso: z.string().regex(/^[A-Z]{2}$/),
          dialCode: z.string().regex(/^\+\d{1,4}$/),
          nationalNumberLength: z.number().int().min(4).max(14),
          name: z.string().min(1).max(60),
        }),
      )
      .min(1)
      .max(50),
  }),
  navigation: z.object({
    buyerTabs: lenientArray(tabSchema, 6),
    sellerTabs: lenientArray(tabSchema, 6),
  }),
  listing: z.object({
    layout: z.enum(['grid', 'list']).catch('grid'),
    columns: z.number().int().min(1).max(3),
    pageSize: z.number().int().min(6).max(50),
    sortOptions: lenientArray(z.object({ id: z.enum(PRODUCT_SORTS), labelKey: textKey }), 6),
    filters: lenientArray(filterSchema, 12),
    colourSwatches: z
      .record(z.string().min(1).max(40), opaqueColor)
      .refine(entries => Object.keys(entries).length <= 60, 'too many swatches'),
  }),
  /** The buyer home (commerce v1): category strip, banner carousel, curated rows. Marketing-owned. */
  home: z.object({
    /** `{slug}` is replaced by the category slug. */
    categoryImage: z
      .string()
      .max(300)
      .refine(
        t => t.includes('{slug}') && isHomeImage(t.replace('{slug}', 'x')),
        'invalid template',
      ),
    banners: lenientArray(
      z.object({
        id: z.string().min(1).max(40),
        eyebrowKey: textKey,
        titleKey: textKey,
        subtitleKey: textKey,
        image: homeImageUrl,
        query: homeQuerySchema,
      }),
      6,
    ),
    rows: lenientArray(
      z.object({
        id: z.string().min(1).max(40),
        titleKey: textKey,
        query: homeQuerySchema,
        limit: z.number().int().min(4).max(20),
      }),
      8,
    ),
  }),
};

/** The bundled file must satisfy the strict contract (a test and app start both check this). */
const strictSchema = z.object({ schemaVersion: z.literal(2), ...sectionSchemas });
const bundled = strictSchema.parse(bundledJson);

/**
 * Bundled fallback used when there is no network AND no cached config (e.g. first launch offline).
 * Same content as the dummy API response, except it never forces an update: failing open keeps
 * the app usable; the next successful fetch re-applies the real rules.
 */
export const DEFAULT_REMOTE_CONFIG = {
  ...bundled,
  update: {
    ios: { minimumVersion: '0.0.0', latestVersion: '0.0.0', storeUrl: brand.stores.ios },
    android: { minimumVersion: '0.0.0', latestVersion: '0.0.0', storeUrl: brand.stores.android },
  },
} satisfies z.infer<typeof strictSchema>;

/**
 * What the app accepts from the network: `update` is required (it gates the app); every other
 * section defaults to, or on invalid data falls back to, the bundled value.
 */
export const remoteConfigSchema = z.object({
  schemaVersion: z.literal(2),
  update: sectionSchemas.update,
  features: sectionSchemas.features.default(bundled.features).catch(bundled.features),
  killSwitches: sectionSchemas.killSwitches
    .default(bundled.killSwitches)
    .catch(bundled.killSwitches),
  security: sectionSchemas.security
    .default({ blockCompromisedDevices: true })
    .catch({ blockCompromisedDevices: true }), // never weakened by a malformed payload
  theme: sectionSchemas.theme.default(bundled.theme).catch(bundled.theme),
  strings: sectionSchemas.strings.default(bundled.strings).catch(bundled.strings),
  splash: sectionSchemas.splash.default(bundled.splash).catch(bundled.splash),
  auth: sectionSchemas.auth.default(bundled.auth).catch(bundled.auth),
  navigation: sectionSchemas.navigation.default(bundled.navigation).catch(bundled.navigation),
  listing: sectionSchemas.listing.default(bundled.listing).catch(bundled.listing),
  home: sectionSchemas.home.default(bundled.home).catch(bundled.home),
});

export type RemoteConfig = z.infer<typeof remoteConfigSchema>;
export type PlatformUpdateRule = z.infer<typeof platformUpdateRuleSchema>;
export type FeatureFlag = keyof RemoteConfig['features'];
export type KillSwitch = keyof RemoteConfig['killSwitches'];
export type ConfigColorScheme = z.infer<typeof colorSchemeSchema>;
export type TabConfig = z.infer<typeof tabSchema>;
export type TabId = (typeof TAB_IDS)[number];
export type IconName = (typeof ICON_NAMES)[number];
export type ListingConfig = RemoteConfig['listing'];
export type FilterConfig = ListingConfig['filters'][number];
export type AuthConfig = RemoteConfig['auth'];
