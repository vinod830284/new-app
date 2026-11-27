import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { analytics } from '@/core/analytics/analytics';
import { runSafely } from '@/core/errors/globalErrorHandlers';
import { AppText } from '@/shared/ui/AppText';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { openStore } from './openStore';

interface Props {
  storeUrl: string;
  latestVersion: string;
  onDismiss: () => void;
}

export function SoftUpdateBanner({ storeUrl, latestVersion, onDismiss }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const onUpdate = () => {
    analytics.track('update_store_opened', { type: 'soft' });
    runSafely(openStore(storeUrl), 'open-store');
  };
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: colors.surfaceAlt,
          borderColor: colors.border,
          bottom: insets.bottom + TAB_BAR_CLEARANCE,
        },
      ]}
      testID="soft-update-banner"
      accessibilityRole="alert"
    >
      <AppText variant="caption" style={styles.text}>
        Version {latestVersion} is available.
      </AppText>
      <Pressable accessibilityRole="button" onPress={onUpdate} hitSlop={8}>
        <AppText variant="caption" tone="primary">
          Update
        </AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss update banner"
        onPress={onDismiss}
        hitSlop={8}
      >
        <AppText variant="caption" tone="muted">
          Later
        </AppText>
      </Pressable>
    </View>
  );
}

/** Keeps the overlay above the bottom tab bar. */
const TAB_BAR_CLEARANCE = 64;

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  text: { flex: 1 },
});
