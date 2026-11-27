import React from 'react';
import { Text, type TextProps } from 'react-native';

import { typography, type ColorScheme, type TypographyVariant } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

type Tone = 'default' | 'muted' | 'primary' | 'danger';

const TONE_TO_COLOR: Record<Tone, keyof ColorScheme> = {
  default: 'text',
  muted: 'textMuted',
  primary: 'primary',
  danger: 'danger',
};

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  tone?: Tone;
}

/** All text goes through this component so typography and Dynamic Type stay consistent. */
export function AppText({ variant = 'body', tone = 'default', style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[typography[variant], { color: colors[TONE_TO_COLOR[tone]] }, style]}
    />
  );
}
