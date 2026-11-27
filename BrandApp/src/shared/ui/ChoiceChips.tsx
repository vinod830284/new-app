import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** Shown but not selectable (e.g. a size that is out of stock). */
  disabled?: boolean;
  /** Spoken instead of `label` when the visible text is not enough (e.g. "4★ & above, 12 products"). */
  accessibilityLabel?: string;
}

interface Props<T extends string> {
  /** Translated name of the group, announced by screen readers. */
  label: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

/** Single-select chips, exposed to assistive tech as a radio group. Text-free: labels come from callers. */
export function ChoiceChips<T extends string>({
  label,
  choices,
  value,
  onChange,
  testID,
}: Props<T>) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.wrap}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
    >
      {choices.map(choice => {
        const selected = choice.value === value;
        const disabled = choice.disabled === true;
        return (
          <Pressable
            key={choice.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            accessibilityLabel={choice.accessibilityLabel ?? choice.label}
            hitSlop={CHIP_HIT_SLOP} // 36pt chip → 44pt touch target (Apple HIG)
            onPress={() => onChange(choice.value)}
            style={[
              styles.chip,
              {
                borderColor: selected ? colors.text : colors.border,
                backgroundColor: selected ? colors.text : withAlpha(colors.surface, 0.6),
              },
              disabled && styles.disabled,
            ]}
            testID={testID ? `${testID}-${choice.value}` : undefined}
          >
            <AppText
              variant="caption"
              style={{ color: selected ? colors.background : colors.text }}
            >
              {choice.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const CHIP_HIT_SLOP = { top: 4, bottom: 4 };

const styles = StyleSheet.create({
  disabled: { opacity: 0.4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
