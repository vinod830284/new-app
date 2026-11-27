import { isLiquidGlassSupported, LiquidGlassView } from '@callstack/liquid-glass';
import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { glass } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

export interface GlassSurfaceProps extends ViewProps {
  /** `regular` for panels and bars that hold text; `clear` for small controls over photos. */
  effect?: 'regular' | 'clear';
  /** Native glass reacts to touches (grows + shimmers). For buttons and pills only. */
  interactive?: boolean;
  /** Theme tint strength on native glass (0..1). Defaults to `glass.tint`. */
  tint?: number;
  /**
   * `theme` (default) follows light/dark and suits theme-coloured text. `onImage` is a dark glass for
   * white text drawn directly over photography (`onImage` tokens), in both themes.
   */
  tone?: 'theme' | 'onImage';
}

/**
 * The app's glass material. iOS 26+: Apple's Liquid Glass (`UIGlassEffect`) through
 * `@callstack/liquid-glass`, following the light/dark theme. Everywhere else (Android, older iOS)
 * a frosted fallback: a nearly opaque theme surface with a light rim and soft shadow. Readability
 * comes first: text on either version keeps the theme's contrast (see `glass` in tokens).
 */
export function GlassSurface({
  effect = 'regular',
  interactive = false,
  tint = glass.tint,
  tone = 'theme',
  style,
  children,
  ...rest
}: GlassSurfaceProps) {
  const theme = useTheme();
  const { colors } = theme;
  const dark = tone === 'onImage' || theme.dark;
  if (isLiquidGlassSupported) {
    return (
      <LiquidGlassView
        effect={effect}
        interactive={interactive}
        colorScheme={dark ? 'dark' : 'light'}
        tintColor={tone === 'onImage' ? glass.onImageTint : withAlpha(colors.background, tint)}
        style={style}
        {...rest}
      >
        {children}
      </LiquidGlassView>
    );
  }
  return (
    <View
      style={[
        styles.fallback,
        {
          backgroundColor:
            tone === 'onImage' ? glass.onImageFallback : withAlpha(colors.surface, glass.fallback),
          borderColor: dark ? glass.rimDark : glass.rimLight,
          shadowColor: colors.text,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
