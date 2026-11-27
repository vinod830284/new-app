import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { AppText } from '@/shared/ui/AppText';
import { spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';
import { money, type CurrencyCode } from '@/shared/utils/money';

interface Props {
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
  currency: CurrencyCode;
  /** Shows "Add ₹x more for free shipping" when > 0. */
  freeShippingRemainingMinor?: number;
}

/** Subtotal / shipping / total, all from integer paise via the formatter. */
export function OrderTotals({
  subtotalMinor,
  shippingMinor,
  totalMinor,
  currency,
  freeShippingRemainingMinor = 0,
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const format = useFormatters();
  const row = (label: string, value: string, testID: string, strong = false) => (
    <View style={styles.row} testID={testID}>
      <AppText variant={strong ? 'subtitle' : 'body'} tone={strong ? 'default' : 'muted'}>
        {label}
      </AppText>
      <AppText variant={strong ? 'subtitle' : 'price'}>{value}</AppText>
    </View>
  );
  return (
    <View style={styles.wrap}>
      {row(t('checkout.subtotal'), format.money(money(subtotalMinor, currency)), 'totals-subtotal')}
      {row(
        t('checkout.shipping'),
        shippingMinor === 0 ? t('checkout.free') : format.money(money(shippingMinor, currency)),
        'totals-shipping',
      )}
      {freeShippingRemainingMinor > 0 ? (
        <AppText variant="caption" tone="muted">
          {t('checkout.freeShippingHint', {
            amount: format.money(money(freeShippingRemainingMinor, currency)),
          })}
        </AppText>
      ) : null}
      <View style={[styles.divider, { backgroundColor: colors.border }]} />
      {row(t('checkout.total'), format.money(money(totalMinor, currency)), 'totals-total', true)}
      <AppText variant="caption" tone="muted">
        {t('checkout.taxInclusive')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
});
