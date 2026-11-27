import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

interface Props {
  label: string;
  options: {
    value: string;
    label: string;
    color?: string;
    /** Visible text under the circle, when it should differ from `label` (e.g. "Black (12)"). */
    caption?: string;
    /** Spoken instead of `label` (e.g. "Black, 12 products"). */
    accessibilityLabel?: string;
  }[];
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  testID?: string;
}

/** Colour circles, multi-select (colours come from the app config's `colourSwatches`). Text-free. */
export function SwatchPicker({ label, options, selected, onChange, testID }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap} accessibilityLabel={label} testID={testID}>
      {options.map(option => {
        const on = selected.includes(option.value);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            onPress={() =>
              onChange(on ? selected.filter(v => v !== option.value) : [...selected, option.value])
            }
            style={styles.item}
            testID={testID ? `${testID}-${option.value}` : undefined}
          >
            <View style={[styles.ring, { borderColor: on ? colors.text : colors.background }]}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: option.color ?? colors.surfaceAlt,
                    borderColor: colors.border,
                  },
                ]}
              />
            </View>
            <AppText
              variant="caption"
              tone={on ? 'default' : 'muted'}
              numberOfLines={2}
              style={styles.caption}
            >
              {option.caption ?? option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  caption: { textAlign: 'center' },
  item: { width: 72, alignItems: 'center', gap: spacing.xs },
  ring: { padding: 3, borderRadius: radius.pill, borderWidth: 1.5 },
  dot: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
});
