import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatPhone } from '@/features/auth';
import { AppText } from '@/shared/ui/AppText';
import { radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';

import type { Address } from '../model/types';

interface Props {
  address: Address;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
}

/** Selectable address (radio for screen readers). */
export function AddressCard({ address, selected, onSelect, onEdit }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const lines = [
    address.line1,
    address.line2,
    `${address.city}, ${address.state} ${address.pincode}`,
    formatPhone(address.phone),
  ].filter(Boolean);
  return (
    <Pressable
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[address.fullName, ...lines].join(', ')}
      style={[
        styles.card,
        selected ? styles.selected : styles.idle,
        {
          borderColor: selected ? colors.text : frosted.borderColor,
          backgroundColor: frosted.backgroundColor,
        },
      ]}
      testID={`address-${address.id}`}
    >
      <View style={styles.head}>
        <View style={[styles.radio, { borderColor: colors.text }]}>
          {selected ? <View style={[styles.dot, { backgroundColor: colors.text }]} /> : null}
        </View>
        <AppText variant="subtitle" style={styles.name} numberOfLines={1}>
          {address.fullName}
        </AppText>
        {address.isDefault ? (
          <AppText variant="label" tone="muted">
            {t('address.default')}
          </AppText>
        ) : null}
      </View>
      {lines.map(line => (
        <AppText key={line} tone="muted" style={styles.indent}>
          {line}
        </AppText>
      ))}
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`${t('checkout.editAddress')} ${address.fullName}`}
        hitSlop={8}
        style={styles.indent}
        testID={`address-edit-${address.id}`}
      >
        <AppText variant="label" style={styles.link}>
          {t('checkout.editAddress')}
        </AppText>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, borderRadius: radius.md, gap: spacing.xxs },
  selected: { borderWidth: 1.5 },
  idle: { borderWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { flex: 1 },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  indent: { marginLeft: 18 + spacing.md },
  link: { textDecorationLine: 'underline', marginTop: spacing.sm },
});
