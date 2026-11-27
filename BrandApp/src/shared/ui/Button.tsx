import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  loading?: boolean;
  /** Stretch to fill the row (e.g. side-by-side footer buttons). */
  flex?: boolean;
}

export function Button({
  title,
  variant = 'primary',
  loading = false,
  disabled,
  flex,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const isPrimary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        flex && styles.flex,
        isPrimary
          ? { backgroundColor: colors.primary }
          : variant === 'ghost'
          ? styles.ghost
          : {
              backgroundColor: withAlpha(colors.surface, 0.55),
              borderColor: colors.text,
              borderWidth: 1,
            },
        (pressed || isDisabled) && styles.dimmed,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.onPrimary : colors.text} />
      ) : (
        <AppText
          variant="label"
          numberOfLines={1}
          adjustsFontSizeToFit // long labels in half-width buttons shrink instead of wrapping
          minimumFontScale={0.8}
          style={[styles.text, { color: isPrimary ? colors.onPrimary : colors.text }]}
        >
          {title}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.6 },
  flex: { flex: 1 },
  ghost: { backgroundColor: 'transparent' },
  text: { fontSize: 13, letterSpacing: 1.4 },
});
