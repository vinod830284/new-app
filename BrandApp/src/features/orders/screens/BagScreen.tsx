import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { GlassActionBar } from '@/shared/ui/GlassActionBar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { layout, spacing } from '@/shared/theme/tokens';

import { CartLineRow } from '../components/CartLineRow';
import { OrderTotals } from '../components/OrderTotals';
import { useCart, useSetCartQuantity } from '../hooks/orderQueries';
import { orderErrorMessage } from '../model/orderMessages';

interface Props {
  onCheckout: () => void;
  onOpenProduct: (productId: string) => void;
  onShop: () => void;
}

/** The bag: lines with live prices and stock, server-computed totals, then checkout. */
export function BagScreen({ onCheckout, onOpenProduct, onShop }: Props) {
  const { t } = useTranslation();
  const barInset = useFloatingBarInset();
  const cart = useCart();
  const setQuantity = useSetCartQuantity();
  const lines = cart.data?.lines ?? [];
  const blocked = lines.some(line => line.stock < line.quantity);

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader
        variant="large"
        title={t('bag.title')}
        subtitle={
          cart.data?.totals.itemCount
            ? t('bag.count', { count: cart.data.totals.itemCount })
            : undefined
        }
      />
      <FlatList
        contentContainerStyle={{
          paddingBottom: lines.length ? spacing.lg : barInset + spacing.xxl,
        }}
        testID="bag-screen"
        data={lines}
        keyExtractor={line => line.variantId}
        renderItem={({ item }) => (
          <CartLineRow
            line={item}
            busy={setQuantity.isPending}
            onQuantity={quantity => setQuantity.mutate({ variantId: item.variantId, quantity })}
            onRemove={() => setQuantity.mutate({ variantId: item.variantId, quantity: 0 })}
            onOpen={() => onOpenProduct(item.productId)}
          />
        )}
        ListEmptyComponent={
          cart.isPending ? (
            <LoadingState label={t('common.loading')} />
          ) : cart.isError ? (
            <ErrorState
              title={t('common.somethingWentWrong')}
              message={toUserMessage(cart.error)}
              retryLabel={t('common.tryAgain')}
              onRetry={() => {
                cart.refetch().catch(() => undefined);
              }}
            />
          ) : (
            <View style={styles.empty}>
              <EmptyState title={t('bag.emptyTitle')} message={t('bag.emptyMessage')} />
              <Button
                title={t('bag.continueShopping')}
                variant="secondary"
                onPress={onShop}
                testID="bag-continue-shopping"
              />
            </View>
          )
        }
        ListFooterComponent={
          cart.data && lines.length ? (
            <View style={styles.summary}>
              {setQuantity.isError ? (
                <AppText tone="danger" accessibilityRole="alert">
                  {orderErrorMessage(setQuantity.error)}
                </AppText>
              ) : null}
              <OrderTotals {...cart.data.totals} currency={cart.data.currency} />
            </View>
          ) : undefined
        }
      />
      {lines.length ? (
        <GlassActionBar>
          {blocked ? (
            <AppText variant="caption" tone="danger">
              {t('bag.fixStock')}
            </AppText>
          ) : null}
          <Button
            title={t('bag.checkout')}
            disabled={blocked}
            onPress={onCheckout}
            testID="bag-checkout"
          />
        </GlassActionBar>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { padding: layout.gutter, gap: spacing.lg },
  summary: { padding: layout.gutter, gap: spacing.md },
});
