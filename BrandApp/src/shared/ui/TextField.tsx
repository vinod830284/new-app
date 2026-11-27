import React, { type Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { radius, spacing, typography } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  /** Fixed text before the input, e.g. a dial code ("+91"). */
  prefix?: string;
  ref?: Ref<TextInputInstance>;
}

/** React 19: `ref` is a regular prop — no forwardRef needed. */
export function TextField({ label, error, prefix, style, ref, ...rest }: TextFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <View
        style={[
          styles.field,
          {
            backgroundColor: withAlpha(colors.surface, 0.72),
            borderColor: error ? colors.danger : colors.border,
          },
        ]}
      >
        {prefix ? (
          <View style={[styles.prefix, { borderRightColor: colors.border }]}>
            <AppText>{prefix}</AppText>
          </View>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={prefix ? `${label} ${prefix}` : label}
          accessibilityHint={error}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text }, style]}
          {...rest}
        />
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  prefix: {
    paddingHorizontal: spacing.md,
    alignSelf: 'stretch',
    justifyContent: 'center',
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  input: { ...typography.body, flex: 1, paddingHorizontal: spacing.md, minHeight: 52 },
});
