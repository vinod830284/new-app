import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

export interface ToggleChip {
  value: string;
  label: string;
  /** Spoken instead of `label` when the visible text is not enough (e.g. "M, 12 products"). */
  accessibilityLabel?: string;
}

interface Props {
  /** Translated name of the group, announced by screen readers. */
  label: string;
  choices: readonly ToggleChip[];
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  testID?: string;
}

/** Multi-select chips (each one a checkbox for assistive tech). Text-free: labels come from callers. */
export function ToggleChips({ label, choices, selected, onChange, testID }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap} accessibilityLabel={label} testID={testID}>
      {choices.map(choice => {
        const on = selected.includes(choice.value);
        return (
          <Pressable
            key={choice.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={choice.accessibilityLabel ?? choice.label}
            hitSlop={CHIP_HIT_SLOP} // 36pt chip → 44pt touch target (Apple HIG)
            onPress={() =>
              onChange(on ? selected.filter(v => v !== choice.value) : [...selected, choice.value])
            }
            style={[
              styles.chip,
              {
                borderColor: on ? colors.text : colors.border,
                backgroundColor: on ? colors.text : withAlpha(colors.surface, 0.6),
              },
            ]}
            testID={testID ? `${testID}-${choice.value}` : undefined}
          >
            <AppText variant="caption" style={{ color: on ? colors.background : colors.text }}>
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
