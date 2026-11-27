import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName as ConfigIconName } from '@/core/remoteConfig/remoteConfig.schema';
import { withAlpha } from '@/shared/theme/color';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';
import { AppText } from '@/shared/ui/AppText';
import { GlassSurface } from '@/shared/ui/GlassSurface';
import { Icon, type IconName } from '@/shared/ui/Icon';

/** Height of the capsule itself (tab row + its padding), without the bottom safe-area gap. */
export const TAB_BAR_CAPSULE_HEIGHT = 58 + spacing.xs * 2;

/** Total space the floating bar covers at the bottom of the screen. */
export function floatingTabBarHeight(bottomInset: number): number {
  return TAB_BAR_CAPSULE_HEIGHT + Math.max(bottomInset, spacing.md) + spacing.sm;
}

/** Outline when idle, filled when active (list has no fill: it gets a heavier stroke). */
const ICONS: Record<ConfigIconName, { idle: IconName; active: IconName }> = {
  home: { idle: 'home', active: 'homeFilled' },
  heart: { idle: 'heart', active: 'heartFilled' },
  user: { idle: 'user', active: 'userFilled' },
  grid: { idle: 'grid', active: 'gridFilled' },
  search: { idle: 'search', active: 'search' },
  bag: { idle: 'bag', active: 'bagFilled' },
  list: { idle: 'list', active: 'list' },
};

/**
 * Floating glass tab bar: the active tab shows a filled icon on a soft pill (behind the icon only) and
 * a bolder label; labels are sentence case; the bag badge is ringed so it reads on any background.
 */
export function AppTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.outer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
      pointerEvents="box-none"
    >
      <GlassSurface style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key]!;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const badge = options.tabBarBadge;
          const iconName = (options as { iconName?: ConfigIconName }).iconName ?? 'grid';
          const icon = ICONS[iconName];
          const color = focused ? colors.text : colors.textMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge === undefined ? label : `${label}, ${badge}`}
              testID={options.tabBarButtonTestID}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              }}
            >
              <View
                style={[
                  styles.indicator,
                  focused && { backgroundColor: withAlpha(colors.text, 0.1) },
                ]}
              >
                <Icon
                  name={focused ? icon.active : icon.idle}
                  color={color}
                  size={22}
                  strokeWidth={focused && iconName === 'list' ? 2.4 : 1.7}
                />
                {badge === undefined ? null : (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: colors.primary, borderColor: colors.surface },
                    ]}
                    testID={`${options.tabBarButtonTestID ?? route.name}-badge`}
                  >
                    <AppText style={[styles.badgeText, { color: colors.onPrimary }]}>
                      {String(badge)}
                    </AppText>
                  </View>
                )}
              </View>
              <AppText
                style={[styles.label, focused ? styles.labelActive : null, { color }]}
                numberOfLines={1}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  // Floats over the screen: content scrolls underneath the glass.
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: layout.gutter + spacing.xs,
  },
  bar: { flexDirection: 'row', borderRadius: radius.pill, padding: spacing.xs },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 58,
    borderRadius: radius.pill,
  },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.85 },
  indicator: {
    width: 56,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, lineHeight: 13, fontWeight: '500', letterSpacing: 0.2 },
  labelActive: { fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -1,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, lineHeight: 12, fontWeight: '700' },
});
