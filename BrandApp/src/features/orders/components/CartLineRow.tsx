import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { AppText } from '@/shared/ui/AppText';
import { QuantityStepper } from '@/shared/ui/QuantityStepper';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';
import { money } from '@/shared/utils/money';

import { lineTotalMinor, MAX_QUANTITY } from '../model/pricing';
import type { CartLine } from '../model/types';

interface Props {
  line: CartLine;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  onOpen: () => void;
  busy?: boolean;
}

export function CartLineRow({ line, onQuantity, onRemove, onOpen, busy }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const format = useFormatters();
  const total = lineTotalMinor({
    unitPriceMinor: line.unitPrice.amountMinor,
    quantity: line.quantity,
  });
  const shortage =
    line.stock === 0
      ? t('bag.soldOut')
      : line.stock < line.quantity
      ? t('bag.onlyLeft', { count: line.stock })
      : null;
  return (
    <View style={[styles.row, frosted]} testID={`bag-line-${line.variantId}`}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={line.title}>
        <View style={[styles.image, { backgroundColor: colors.surfaceAlt }]}>
          {line.thumbnailUrl ? (
            <Image
              source={{ uri: line.thumbnailUrl }}
              style={StyleSheet.absoluteFill}
              accessibilityIgnoresInvertColors
            />
          ) : null}
        </View>
      </Pressable>
      <View style={styles.body}>
        <AppText variant="label" tone="muted" numberOfLines={1}>
          {line.sellerName}
        </AppText>
        <AppText numberOfLines={2}>{line.title}</AppText>
        <AppText variant="caption" tone="muted">
          {t('bag.sizeColour', { size: line.size, colour: line.colour })}
        </AppText>
        <AppText variant="price">{format.money(money(total, line.unitPrice.currency))}</AppText>
        {shortage ? (
          <AppText variant="caption" tone="danger" accessibilityRole="alert">
            {shortage}
          </AppText>
        ) : null}
        <View style={styles.actions}>
          <QuantityStepper
            value={line.quantity}
            max={Math.max(1, Math.min(MAX_QUANTITY, Math.max(line.stock, line.quantity)))}
            onChange={onQuantity}
            disabled={busy}
            labels={{
              decrease: t('bag.decrease'),
              increase: t('bag.increase'),
              value: t('bag.quantity'),
            }}
            testID={`bag-qty-${line.variantId}`}
          />
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={`${t('bag.remove')} ${line.title}`}
            hitSlop={8}
            testID={`bag-remove-${line.variantId}`}
          >
            <AppText variant="label" style={styles.remove}>
              {t('bag.remove')}
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    marginHorizontal: layout.gutter,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  image: { width: 84, height: 112, overflow: 'hidden', borderRadius: radius.sm },
  body: { flex: 1, gap: spacing.xxs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  remove: { textDecorationLine: 'underline' },
});
