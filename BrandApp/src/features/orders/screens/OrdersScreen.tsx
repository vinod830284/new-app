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
import { Screen } from '@/shared/ui/Screen';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';

import { useOrders } from '../hooks/orderQueries';
import { ORDER_STATUS_KEY } from '../model/orderMessages';

interface Props {
  onBack: () => void;
  onOpenOrder: (orderId: string) => void;
}

/** Order history, newest first. */
export function OrdersScreen({ onBack, onOpenOrder }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const format = useFormatters();
  const orders = useOrders();
  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <AppHeader title={t('orders.title')} onBack={onBack} backLabel={t('common.back')} />
      <FlatList
        testID="orders-screen"
        data={orders.data ?? []}
        keyExtractor={order => order.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onOpenOrder(item.id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, frosted, pressed && styles.pressed]}
            testID={`order-row-${item.id}`}
          >
            <View style={styles.flex}>
              <AppText variant="label" tone="muted">
                {t(ORDER_STATUS_KEY[item.status])} ·{' '}
                {t('orders.placedOn', { date: format.date(item.placedAt) })}
              </AppText>
              <AppText numberOfLines={1}>
                {t('orders.itemsAndMore', {
                  title: item.firstItemTitle,
                  count: Math.max(0, item.itemCount - 1),
                })}
              </AppText>
              <AppText variant="price">{format.money(item.total)}</AppText>
            </View>
            <Icon name="chevronRight" color={colors.textMuted} size={16} />
          </Pressable>
        )}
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
            <EmptyState title={t('orders.emptyTitle')} message={t('orders.emptyMessage')} />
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
  flex: { flex: 1, gap: spacing.xxs },
});
