import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { layout } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { Icon, type IconName } from './Icon';

interface Props {
  icon: IconName;
  /** Translated; announced by screen readers. */
  label: string;
  onPress: () => void;
  /** Small dot (e.g. "filters active"). */
  badge?: boolean;
  testID?: string;
  selected?: boolean;
}

/** 44×44 touch target with a centred icon. */
export function IconButton({ icon, label, onPress, badge, testID, selected }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      hitSlop={6}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID={testID}
    >
      <Icon name={icon} color={colors.text} />
      {badge ? <View style={[styles.badge, { backgroundColor: colors.text }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: layout.minTouch,
    height: layout.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  badge: { position: 'absolute', top: 9, right: 8, width: 7, height: 7, borderRadius: 4 },
});
