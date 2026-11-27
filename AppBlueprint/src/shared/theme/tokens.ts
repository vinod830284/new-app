/**
 * Design tokens — the only place raw colours, spacing and type sizes are defined.
 * Components consume semantic names (`colors.textMuted`), never hex values.
 */
export const palette = {
  white: '#FFFFFF',
  black: '#0B0D12',
  gray50: '#F6F7F9',
  gray100: '#ECEEF2',
  gray300: '#C5CAD3',
  gray500: '#6B7280',
  gray700: '#374151',
  gray800: '#1F2430',
  gray900: '#151922',
  blue500: '#2563EB',
  blue400: '#60A5FA',
  red500: '#DC2626',
  red400: '#F87171',
  amber500: '#D97706',
} as const;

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
}

export const lightColors: ColorScheme = {
  background: palette.gray50,
  surface: palette.white,
  surfaceAlt: palette.gray100,
  border: palette.gray300,
  text: palette.black,
  textMuted: palette.gray500,
  primary: palette.blue500,
  onPrimary: palette.white,
  danger: palette.red500,
  warning: palette.amber500,
};

export const darkColors: ColorScheme = {
  background: palette.black,
  surface: palette.gray900,
  surfaceAlt: palette.gray800,
  border: palette.gray700,
  text: palette.gray50,
  textMuted: palette.gray300,
  primary: palette.blue400,
  onPrimary: palette.black,
  danger: palette.red400,
  warning: palette.amber500,
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 16 } as const;

export const typography = {
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  subtitle: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;
