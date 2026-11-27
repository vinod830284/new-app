import React from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

/** Full-width status strip (offline, maintenance, etc.). */
export function Banner({ message, testID }: { message: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.banner, { backgroundColor: colors.warning }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <AppText variant="caption" style={{ color: colors.onPrimary }}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { paddingVertical: spacing.xs, paddingHorizontal: spacing.lg, alignItems: 'center' },
});
