import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/shared/hooks/useReduceMotion';
import { glass, layout, motion, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';
import { GlassSurface } from './GlassSurface';
import { IconButton } from './IconButton';
import { Portal } from './Portal';

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Translated label of the close button (also used for the scrim). */
  closeLabel: string;
  /** Sticky bottom area (e.g. "Clear" / "Show results"). */
  footer?: ReactNode;
  children: ReactNode;
  side?: 'left' | 'right';
  testID?: string;
}

/**
 * Side drawer for filters and similar panels. In-tree (via Portal, never a Modal), animated with
 * the native driver, closes on scrim tap and Android back, respects "reduce motion", and is a
 * modal region for screen readers.
 */
export function Drawer({
  visible,
  onClose,
  title,
  closeLabel,
  footer,
  children,
  side = 'right',
  testID,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(screenWidth * 0.86, 420);
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (visible) setMounted(true);
    if (reduceMotion) {
      // No animation at all (not a zero-length one, which still waits for frames).
      progress.setValue(visible ? 1 : 0);
      if (!visible) setMounted(false);
      return undefined;
    }
    let cancelled = false;
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: motion.normal,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visible && !cancelled) setMounted(false);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, progress, reduceMotion]);

  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!mounted) return null;

  const offscreen = side === 'right' ? width : -width;
  return (
    <Portal>
      <View style={StyleSheet.absoluteFill} testID={testID}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={closeLabel}
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            side === 'right' ? styles.right : styles.left,
            {
              width,
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [offscreen, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <GlassSurface
            tint={glass.panelTint}
            style={[
              styles.glass,
              side === 'right' ? styles.glassRight : styles.glassLeft,
              { paddingTop: insets.top },
            ]}
          >
            <View style={[styles.head, { borderBottomColor: colors.border }]}>
              <AppText variant="subtitle" accessibilityRole="header">
                {title}
              </AppText>
              <IconButton icon="close" label={closeLabel} onPress={onClose} testID="drawer-close" />
            </View>
            {/* The scroll area ends where the footer starts AND clips: without the clip, content
              scrolled below it still won touches over the footer (found on device). */}
            <View style={styles.scroll}>
              <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                {children}
              </ScrollView>
            </View>
            {footer ? (
              <View
                style={[
                  styles.footer,
                  {
                    borderTopColor: colors.border,
                    paddingBottom: Math.max(insets.bottom, spacing.lg),
                  },
                ]}
              >
                {footer}
              </View>
            ) : null}
          </GlassSurface>
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 0, bottom: 0 },
  glass: { flex: 1, overflow: 'hidden' },
  glassRight: { borderTopLeftRadius: glass.radius, borderBottomLeftRadius: glass.radius },
  glassLeft: { borderTopRightRadius: glass.radius, borderBottomRightRadius: glass.radius },
  right: { right: 0 },
  left: { left: 0 },
  head: {
    height: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: layout.gutter,
    paddingRight: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scroll: { flex: 1, overflow: 'hidden' },
  body: { padding: layout.gutter, gap: spacing.xl },
  footer: {
    zIndex: 1,
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
