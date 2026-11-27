// The default theme comes straight from the app-config file (plain data, no app code), so the
// bundled look and the API's default look are the same thing. shared/ stays free of core/.
import appConfig from '../../../config/app-config.json';

/**
 * Design tokens: the ONLY place colours, spacing, radii and type are defined.
 * Components use semantic names (`colors.textMuted`), never hex values.
 *
 * Look: monochrome (black / white / greys), generous whitespace, square-ish corners, small
 * uppercase labels with letter spacing. Colours can be overridden at runtime by the app-config
 * API (`theme.light` / `theme.dark`), see themeStore.ts.
 */
export interface ColorScheme {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  danger: string;
  warning: string;
  /** Scrims behind drawers and sheets. */
  overlay: string;
  /** Three soft colour fields painted behind every screen (`AmbientBackground`) for the glass to refract. */
  ambient1: string;
  ambient2: string;
  ambient3: string;
}

export const lightColors: ColorScheme = appConfig.theme.light;
export const darkColors: ColorScheme = appConfig.theme.dark;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Rounded, glass-friendly corners: controls `sm`, cards `md`, sheets/panels `lg`. */
export const radius = { sm: 12, md: 18, lg: 26, pill: 999 } as const;

export const layout = {
  /** Horizontal page padding used by headers, lists and forms. */
  gutter: spacing.lg,
  headerHeight: 52,
  minTouch: 44,
  /** Product image aspect ratio (width / height) used by cards and the detail pager. */
  productImageRatio: 3 / 4,
} as const;

/**
 * Text and scrims drawn directly on photography (splash, sign-in). Fixed in both themes: the photo
 * underneath does not change with the theme, and the scrim keeps white text above 4.5:1 on it.
 */
export const onImage = {
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.85)',
  scrim: 'rgba(0,0,0,0.45)',
  scrimStrong: 'rgba(0,0,0,0.6)',
} as const;

/** Glass surfaces: how much of the theme colour tints the material (0 = clear, 1 = opaque). */
export const glass = {
  /** Native liquid glass (iOS 26+): light tint keeps text readable while the content shows through. */
  tint: 0.45,
  /**
   * List rows and small cards: a translucent theme surface (no native glass per row, which would be
   * costly in long lists) that still lets the colour field through.
   */
  frosted: 0.5,
  frostedDark: 0.55,
  /** Large panels full of controls (drawers) need a stronger tint than bars. */
  panelTint: 0.7,
  /** Frosted fallback (Android, iOS < 26) has no blur, so it must be nearly opaque to stay readable. */
  fallback: 0.8,
  radius: 24,
  /** Hairline highlight on the fallback's edge (the light catching the glass). */
  rimLight: 'rgba(255,255,255,0.75)',
  rimDark: 'rgba(255,255,255,0.09)',
  /** Dark glass for white text over photos (`GlassSurface tone="onImage"`). */
  onImageTint: 'rgba(0,0,0,0.25)',
  onImageFallback: 'rgba(20,20,20,0.55)',
} as const;

export const motion = {
  fast: 150,
  normal: 250,
  slow: 450,
} as const;

export const typography = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3 },
  subtitle: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  /** Small uppercase labels (brand names, section titles, tab labels). */
  label: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  price: { fontSize: 15, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
} as const;

export type TypographyVariant = keyof typeof typography;
