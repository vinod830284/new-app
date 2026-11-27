import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { Icon } from '@/shared/ui/Icon';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';

import type { ReceivedOrder } from '../model/types';
import { useReceivedOrders } from '../hooks/sellerQueries';

/** "To ship" while any of this seller's lines is pending; otherwise shipped / cancelled. */
export function fulfilmentLabelKey(order: ReceivedOrder) {
  if (order.items.some(i => i.fulfilment === 'pending') && order.status === 'placed') {
    return 'sellerOrders.toShip' as const;
  }
  if (order.items.every(i => i.fulfilment === 'cancelled'))
    return 'sellerOrders.cancelled' as const;
  return 'sellerOrders.shipped' as const;
}

export function SellerOrdersScreen({ onOpenOrder }: { onOpenOrder: (orderId: string) => void }) {
  const { t } = useTranslation();
  const barInset = useFloatingBarInset();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const format = useFormatters();
  const orders = useReceivedOrders();
  return (
    <Screen edges={['left', 'right']}>
      <AppHeader variant="large" title={t('sellerOrders.title')} />
      <FlatList
        contentContainerStyle={{ paddingBottom: barInset + spacing.xxl }}
        testID="seller-orders"
        data={orders.data ?? []}
        keyExtractor={o => o.id}
        renderItem={({ item }) => {
          const label = fulfilmentLabelKey(item);
          return (
            <Pressable
              onPress={() => onOpenOrder(item.id)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.row, frosted, pressed && styles.pressed]}
              testID={`seller-order-${item.id}`}
            >
              <View style={styles.body}>
                <AppText
                  variant="label"
                  tone={label === 'sellerOrders.toShip' ? 'default' : 'muted'}
                >
                  {t(label)} · {format.date(item.placedAt)}
                </AppText>
                <AppText numberOfLines={1}>
                  {item.items.map(i => `${i.quantity} × ${i.title}`).join(', ')}
                </AppText>
                <AppText variant="price">{format.money(item.total)}</AppText>
              </View>
              <Icon name="chevronRight" color={colors.textMuted} size={16} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          orders.isPending ? (
            <LoadingState label={t('common.loading')} />
          ) : orders.isError ? (
            <ErrorState
              title={t('common.somethingWentWrong')}
              message={toUserMessage(orders.error)}
              retryLabel={t('common.tryAgain')}
              onRetry={() => {
                orders.refetch().catch(() => undefined);
              }}
            />
          ) : (
            <EmptyState
              title={t('sellerOrders.emptyTitle')}
              message={t('sellerOrders.emptyMessage')}
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    marginHorizontal: layout.gutter,
    marginBottom: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.6 },
  body: { flex: 1, gap: spacing.xxs },
});
