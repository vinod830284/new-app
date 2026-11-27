import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFloatingBarInset } from './FloatingBarInset';
import { GlassSurface } from './GlassSurface';

interface Props {
  children: ReactNode;
  /** Lay the children out side by side (e.g. one flexible button) instead of stacked. */
  row?: boolean;
  testID?: string;
}

/**
 * Sticky bottom action area (add to bag, checkout, place order): a floating glass card above the
 * home indicator (or above the floating tab bar). Handles the bottom inset, so screens use `edges`
 * without `bottom`.
 */
export function GlassActionBar({ children, row = false, testID }: Props) {
  const insets = useSafeAreaInsets();
  // Inside the tabs the floating tab bar covers the bottom: sit just above it.
  const barInset = useFloatingBarInset();
  return (
    <View
      style={[
        styles.outer,
        { paddingBottom: barInset ? barInset : Math.max(insets.bottom, spacing.md) },
      ]}
      testID={testID}
    >
      <GlassSurface style={[styles.card, row && styles.row]}>{children}</GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row' },
});
