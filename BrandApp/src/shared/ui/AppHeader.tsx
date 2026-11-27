import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';
import { GlassSurface } from './GlassSurface';
import { IconButton } from './IconButton';

export interface AppHeaderProps {
  title?: string;
  /** Large: page title under the bar (top-level screens). Compact: centred title (pushed screens). */
  variant?: 'large' | 'compact';
  subtitle?: string;
  /** Shows a back button when given. */
  onBack?: () => void;
  /** Translated label for the back button. Required with `onBack`. */
  backLabel?: string;
  /** Trailing actions (IconButtons). */
  actions?: ReactNode;
  /** Draw the bottom hairline (off by default: the header sits on the screen's colour field). */
  bordered?: boolean;
  testID?: string;
}

/**
 * The app's own header (navigation headers are disabled everywhere). Handles the status-bar inset,
 * so screens using it should not add a top safe-area edge. Text-free: callers pass translated text.
 */
export function AppHeader({
  title,
  variant = 'compact',
  subtitle,
  onBack,
  backLabel,
  actions,
  bordered = false,
  testID,
}: AppHeaderProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        { paddingTop: insets.top },
        bordered && {
          borderBottomColor: colors.border,
          borderBottomWidth: StyleSheet.hairlineWidth,
        },
      ]}
      testID={testID}
    >
      <View style={styles.bar}>
        <View style={styles.side}>
          {onBack ? (
            // iOS 26 style: controls float on small glass shapes over the content.
            <GlassSurface interactive style={styles.circle}>
              <IconButton
                icon="back"
                label={backLabel ?? ''}
                onPress={onBack}
                testID="header-back"
              />
            </GlassSurface>
          ) : null}
        </View>
        {variant === 'compact' && title ? (
          <AppText
            variant="subtitle"
            numberOfLines={1}
            accessibilityRole="header"
            style={styles.center}
          >
            {title}
          </AppText>
        ) : (
          <View style={styles.center} />
        )}
        <View style={[styles.side, styles.actions]}>
          {actions ? <GlassSurface style={styles.capsule}>{actions}</GlassSurface> : null}
        </View>
      </View>
      {variant === 'large' && title ? (
        <View style={styles.large}>
          <AppText variant="display" accessibilityRole="header" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? <AppText tone="muted">{subtitle}</AppText> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  side: { minWidth: layout.minTouch * 2, flexDirection: 'row', alignItems: 'center' },
  actions: { justifyContent: 'flex-end' },
  circle: { borderRadius: radius.pill, overflow: 'hidden', marginLeft: spacing.sm },
  capsule: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginRight: spacing.sm,
    paddingHorizontal: spacing.xxs,
  },
  center: { flex: 1, textAlign: 'center' },
  large: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.xxs },
});
