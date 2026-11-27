import React, { useRef, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { AppText } from './AppText';

interface Props {
  length: number;
  value: string;
  onChange: (code: string) => void;
  /** Called once all digits are entered. */
  onComplete?: (code: string) => void;
  /** Translated, e.g. "Verification code". */
  label: string;
  error?: string;
  ref?: Ref<TextInputInstance>;
  testID?: string;
}

/**
 * One real TextInput (hidden) drawn as boxes. A single field keeps SMS autofill working
 * (iOS `oneTimeCode`, Android `sms-otp`) and paste of the whole code.
 */
export function OtpInput({
  length,
  value,
  onChange,
  onComplete,
  label,
  error,
  ref,
  testID,
}: Props) {
  const { colors } = useTheme();
  const inner = useRef<TextInputInstance>(null);
  const input = (ref as React.RefObject<TextInputInstance> | undefined) ?? inner;
  return (
    <View style={styles.container}>
      <Pressable
        style={styles.boxes}
        onPress={() => input.current?.focus()}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length }, (_, index) => {
          const char = value[index];
          const active = index === Math.min(value.length, length - 1);
          return (
            <View
              key={index}
              style={[
                styles.box,
                {
                  borderColor: error ? colors.danger : active ? colors.text : colors.border,
                  backgroundColor: withAlpha(colors.surface, 0.72),
                },
              ]}
            >
              <AppText variant="title">{char ?? ''}</AppText>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={input}
        value={value}
        onChangeText={text => {
          const digits = text.replace(/\D/g, '').slice(0, length);
          onChange(digits);
          if (digits.length === length) onComplete?.(digits);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        autoFocus
        accessibilityLabel={label}
        style={styles.hidden}
        caretHidden
        testID={testID}
      />
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  boxes: { flexDirection: 'row', gap: spacing.sm },
  box: {
    flex: 1,
    aspectRatio: 0.85,
    maxWidth: 56,
    borderWidth: 1,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
