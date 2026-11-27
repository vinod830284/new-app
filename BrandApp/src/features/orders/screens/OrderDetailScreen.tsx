import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { useScreenCaptureProtection } from '@/core/security/screenProtection';
import { formatPhone } from '@/features/auth';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { layout, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { OrderTotals } from '../components/OrderTotals';
import { useOrder } from '../hooks/orderQueries';
import { displayOrderNumber, ORDER_STATUS_KEY } from '../model/orderMessages';

interface Props {
  /** Validated by the route adapter; someone else's id simply isn't found. */
  orderId: string;
  onBack: () => void;
}

export function OrderDetailScreen({ orderId, onBack }: Props) {
  useScreenCaptureProtection(); // delivery address (Android)
  const { t } = useTranslation();
  const { colors } = useTheme();
  const format = useFormatters();
  const { data: order, isPending, isError, error, refetch } = useOrder(orderId);

  const header = (
    <AppHeader
      title={
        order ? t('orders.orderNumber', { id: displayOrderNumber(order.id) }) : t('orders.title')
      }
      onBack={onBack}
      backLabel={t('common.back')}
    />
  );
  if (isPending || isError || !order) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        {header}
        {isPending ? (
          <LoadingState label={t('common.loading')} />
        ) : isError ? (
          <ErrorState
            title={t('common.somethingWentWrong')}
            message={toUserMessage(error)}
            retryLabel={t('common.tryAgain')}
            onRetry={() => {
              refetch().catch(() => undefined);
            }}
          />
        ) : (
          <EmptyState title={t('orders.notFoundTitle')} message={t('orders.notFoundMessage')} />
        )}
      </Screen>
    );
  }

  const ship = order.shipTo;
  return (
    <Screen edges={['left', 'right', 'bottom']}>
      {header}
      <ScrollView contentContainerStyle={styles.content} testID="order-detail">
        <View style={styles.section}>
          <AppText variant="title">{t(ORDER_STATUS_KEY[order.status])}</AppText>
          <AppText tone="muted">
            {t('orders.placedOn', { date: format.dateTime(order.placedAt) })}
          </AppText>
        </View>

        <View style={styles.section}>
          <AppText variant="label">{t('orders.items')}</AppText>
          {order.items.map(item => (
            <View key={item.variantId} style={[styles.item, { borderBottomColor: colors.border }]}>
              <View style={styles.flex}>
                <AppText variant="label" tone="muted">
                  {item.sellerName}
                </AppText>
                <AppText>{item.title}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('bag.sizeColour', { size: item.size, colour: item.colour })} ·{' '}
                  {t('orders.qty', { count: item.quantity })}
                </AppText>
              </View>
              <AppText variant="price">{format.money(item.lineTotal)}</AppText>
            </View>
          ))}
          <OrderTotals
            subtotalMinor={order.subtotal.amountMinor}
            shippingMinor={order.shipping.amountMinor}
            totalMinor={order.total.amountMinor}
            currency={order.total.currency}
          />
        </View>

        <View style={styles.section}>
          <AppText variant="label">{t('orders.shipTo')}</AppText>
          <AppText variant="subtitle">{ship.fullName}</AppText>
          {[
            ship.line1,
            ship.line2,
            `${ship.city}, ${ship.state} ${ship.pincode}`,
            formatPhone(ship.phone),
          ]
            .filter(Boolean)
            .map(line => (
              <AppText key={line} tone="muted">
                {line}
              </AppText>
            ))}
        </View>

        <View style={styles.section}>
          <AppText variant="label">{t('orders.payment')}</AppText>
          <AppText>{t('checkout.cod')}</AppText>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.gutter, gap: spacing.xxl, paddingBottom: spacing.xxxl },
  section: { gap: spacing.sm },
  item: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1, gap: spacing.xxs },
});
