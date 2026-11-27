import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { layout, radius } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

interface Props {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  /** Translated labels. */
  labels: { decrease: string; increase: string; value: string };
  disabled?: boolean;
  testID?: string;
}

/** − value + with an adjustable role for screen readers (swipe up/down changes the value). */
export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  labels,
  disabled,
  testID,
}: Props) {
  const { colors } = useTheme();
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next !== value) onChange(next);
  };
  return (
    <View
      style={[styles.wrap, { borderColor: colors.border }]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={labels.value}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      testID={testID}
    >
      {[
        { delta: -1, glyph: '−', label: labels.decrease, off: value <= min },
        { delta: 1, glyph: '+', label: labels.increase, off: value >= max },
      ].map((button, index) => (
        <React.Fragment key={button.delta}>
          {index === 1 ? (
            <AppText style={styles.value} testID={testID ? `${testID}-value` : undefined}>
              {String(value)}
            </AppText>
          ) : null}
          <Pressable
            onPress={() => step(button.delta)}
            disabled={disabled || button.off}
            accessibilityLabel={button.label}
            style={({ pressed }) => [styles.button, (pressed || button.off) && styles.dim]}
            hitSlop={4}
            testID={testID ? `${testID}-${button.delta > 0 ? 'plus' : 'minus'}` : undefined}
          >
            <AppText variant="subtitle">{button.glyph}</AppText>
          </Pressable>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  },
  button: { width: layout.minTouch, height: 36, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.35 },
  value: { minWidth: 24, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
