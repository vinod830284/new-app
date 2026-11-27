import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { withAlpha } from '@/shared/theme/color';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import type { Money } from '@/shared/utils/money';

import { compactCount, discountPercent } from '../model/pricing';

/**
 * Selling price, struck-out MRP and "% off" (shown only when there is a discount). One accessible
 * sentence for screen readers instead of three fragments.
 */
export function PriceTag({
  price,
  mrp,
  size = 'md',
}: {
  price: Money;
  mrp: Money;
  size?: 'md' | 'lg';
}) {
  const { t } = useTranslation();
  const format = useFormatters();
  const percent = discountPercent(price, mrp);
  const priceText = format.money(price);
  const label = percent
    ? t('product.priceA11y', { price: priceText, mrp: format.money(mrp), percent })
    : priceText;
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <AppText variant={size === 'lg' ? 'title' : 'price'}>{priceText}</AppText>
      {percent ? (
        <>
          <AppText variant="caption" tone="muted" style={styles.strike}>
            {format.money(mrp)}
          </AppText>
          <AppText variant="caption" style={styles.off}>
            {t('product.off', { percent })}
          </AppText>
        </>
      ) : null}
    </View>
  );
}

/** "4.3 ★ | 2.1k" chip; hidden for products without ratings. */
export function RatingChip({ average, count }: { average: number; count: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (count === 0) return null;
  return (
    <View
      style={[styles.chip, { backgroundColor: withAlpha(colors.surface, 0.88) }]}
      accessible
      accessibilityLabel={t('product.ratingA11y', { rating: average.toFixed(1), count })}
    >
      <AppText style={styles.chipText}>{average.toFixed(1)}</AppText>
      <Icon name="starFilled" color={colors.text} size={11} />
      <View style={[styles.divider, { backgroundColor: colors.border }]} />
      <AppText style={[styles.chipText, { color: colors.textMuted }]}>
        {compactCount(count)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: spacing.xs },
  strike: { textDecorationLine: 'line-through' },
  off: { fontWeight: '700' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  chipText: { fontSize: 11, lineHeight: 13, fontWeight: '700' },
  divider: { width: StyleSheet.hairlineWidth, height: 10, marginHorizontal: 2 },
});
