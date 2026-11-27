import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { useScreenCaptureProtection } from '@/core/security/screenProtection';
import { formatPhone } from '@/features/auth';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { layout, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { useMarkShipped, useReceivedOrder } from '../hooks/sellerQueries';
import { fulfilmentLabelKey } from './SellerOrdersScreen';

/** One received order: this seller's lines, where to ship, and "Mark as shipped". */
export function SellerOrderDetailScreen({
  orderId,
  onBack,
}: {
  orderId: string;
  onBack: () => void;
}) {
  useScreenCaptureProtection(); // buyer's address and phone (Android)
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const format = useFormatters();
  const { data: order, isPending, isError, error, refetch } = useReceivedOrder(orderId);
  const ship = useMarkShipped();

  const header = (
    <AppHeader title={t('sellerOrders.title')} onBack={onBack} backLabel={t('common.back')} />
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
          <EmptyState title={t('sellerOrders.notFound')} />
        )}
      </Screen>
    );
  }

  const label = fulfilmentLabelKey(order);
  const canShip = label === 'sellerOrders.toShip';
  const to = order.shipTo;
  return (
    <Screen edges={['left', 'right']}>
      {header}
      <ScrollView contentContainerStyle={styles.content} testID="seller-order-detail">
        <View style={styles.section}>
          <AppText variant="title" testID="seller-order-status">
            {t(label)}
          </AppText>
          <AppText tone="muted">{format.dateTime(order.placedAt)}</AppText>
        </View>
        <View style={styles.section}>
          <AppText variant="label">{t('sellerOrders.yourItems')}</AppText>
          {order.items.map(item => (
            <View key={item.variantId} style={[styles.item, { borderBottomColor: colors.border }]}>
              <View style={styles.flex}>
                <AppText>{item.title}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('bag.sizeColour', { size: item.size, colour: item.colour })} ·{' '}
                  {t('orders.qty', { count: item.quantity })}
                </AppText>
              </View>
              <AppText variant="price">{format.money(item.lineTotal)}</AppText>
            </View>
          ))}
          <View style={styles.total}>
            <AppText variant="subtitle">{t('checkout.total')}</AppText>
            <AppText variant="subtitle">{format.money(order.total)}</AppText>
          </View>
        </View>
        <View style={styles.section}>
          <AppText variant="label">{t('sellerOrders.shipTo')}</AppText>
          <AppText variant="subtitle">{to.fullName}</AppText>
          {[to.line1, to.line2, `${to.city}, ${to.state} ${to.pincode}`, formatPhone(to.phone)]
            .filter(Boolean)
            .map(line => (
              <AppText key={line} tone="muted">
                {line}
              </AppText>
            ))}
        </View>
      </ScrollView>
      {canShip ? (
        <View
          style={[
            styles.bar,
            { borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          {ship.isError ? (
            <AppText tone="danger" accessibilityRole="alert">
              {t('sellerOrders.notShippable')}
            </AppText>
          ) : null}
          <Button
            title={t('sellerOrders.markShipped')}
            loading={ship.isPending}
            onPress={() => ship.mutate(order.id)}
            testID="seller-mark-shipped"
          />
        </View>
      ) : null}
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
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.sm },
  bar: {
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
