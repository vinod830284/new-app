import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { useKillSwitch } from '@/core/remoteConfig/useRemoteConfig';
import { useScreenCaptureProtection } from '@/core/security/screenProtection';
import { useIntegrityChecksSettled } from '@/core/security/securityStore';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Banner } from '@/shared/ui/Banner';
import { Button } from '@/shared/ui/Button';
import { GlassActionBar } from '@/shared/ui/GlassActionBar';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';
import { money } from '@/shared/utils/money';

import { AddressCard } from '../components/AddressCard';
import { OrderTotals } from '../components/OrderTotals';
import { useAddresses, useCart, usePlaceOrder } from '../hooks/orderQueries';
import { isOrderError } from '../model/errors';
import { orderErrorMessage } from '../model/orderMessages';
import { lineTotalMinor } from '../model/pricing';

interface Props {
  onBack: () => void;
  onAddAddress: () => void;
  onEditAddress: (addressId: string) => void;
  onPlaced: (orderId: string) => void;
  /** Stock changed under the user: back to the bag to fix quantities. */
  onStockProblem: () => void;
}

/**
 * Address → payment (cash on delivery) → summary → place order. The order is priced and stock-checked
 * by the server (repository) again; this screen only shows the current estimate.
 * Placing is blocked while the integrity checks are still running (R5) and when the `checkout` kill
 * switch is on.
 */
export function CheckoutScreen({
  onBack,
  onAddAddress,
  onEditAddress,
  onPlaced,
  onStockProblem,
}: Props) {
  useScreenCaptureProtection(); // addresses and phone numbers on screen (Android)
  const { t } = useTranslation();
  const { colors } = useTheme();
  const format = useFormatters();
  const cart = useCart();
  const addresses = useAddresses();
  const placeOrder = usePlaceOrder();
  const checksSettled = useIntegrityChecksSettled();
  const killed = useKillSwitch('checkout');
  const [selectedId, setSelectedId] = useState<string>();

  // Default to the default address once loaded (and keep a valid selection after edits).
  const list = addresses.data ?? [];
  const selected = list.find(a => a.id === selectedId) ?? list[0];

  const started = useRef(false);
  useEffect(() => {
    if (!started.current && cart.data?.lines.length) {
      started.current = true;
      analytics.track('checkout_started', { item_count: cart.data.totals.itemCount });
    }
  }, [cart.data]);

  if (cart.isError || addresses.isError) {
    return (
      <Screen edges={['left', 'right']}>
        <AppHeader title={t('checkout.title')} onBack={onBack} backLabel={t('common.back')} />
        <ErrorState
          title={t('common.somethingWentWrong')}
          message={toUserMessage(cart.error ?? addresses.error)}
          retryLabel={t('common.tryAgain')}
          onRetry={() => {
            cart.refetch().catch(() => undefined);
            addresses.refetch().catch(() => undefined);
          }}
        />
      </Screen>
    );
  }

  if (cart.isPending || addresses.isPending) {
    return (
      <Screen edges={['left', 'right']}>
        <AppHeader title={t('checkout.title')} onBack={onBack} backLabel={t('common.back')} />
        <LoadingState label={t('common.loading')} />
      </Screen>
    );
  }

  const totals = cart.data?.totals;
  const currency = cart.data?.currency ?? 'INR';
  const canPlace = Boolean(selected && totals?.itemCount && checksSettled && !killed);

  const place = () => {
    if (!selected || placeOrder.isPending) return;
    if (!totals) return;
    placeOrder.mutate(
      { addressId: selected.id, expectedTotalMinor: totals.totalMinor },
      {
        onSuccess: order => onPlaced(order.id),
        onError: error => {
          if (isOrderError(error) && error.code === 'out_of_stock') onStockProblem();
          // Show the new total; the buyer confirms again.
          if (isOrderError(error) && error.code === 'price_changed') {
            cart.refetch().catch(() => undefined);
          }
        },
      },
    );
  };

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader title={t('checkout.title')} onBack={onBack} backLabel={t('common.back')} />
      <ScrollView contentContainerStyle={styles.content} testID="checkout-screen">
        {killed ? <Banner message={t('checkout.unavailable')} testID="checkout-killed" /> : null}

        <View style={styles.section}>
          <AppText variant="label">{t('checkout.address')}</AppText>
          {list.length === 0 ? (
            <AppText tone="muted">{t('checkout.noAddress')}</AppText>
          ) : (
            <View accessibilityRole="radiogroup" style={styles.list}>
              {list.map(address => (
                <AddressCard
                  key={address.id}
                  address={address}
                  selected={address.id === selected?.id}
                  onSelect={() => setSelectedId(address.id)}
                  onEdit={() => onEditAddress(address.id)}
                />
              ))}
            </View>
          )}
          <Button
            title={t('checkout.addAddress')}
            variant="secondary"
            onPress={onAddAddress}
            testID="checkout-add-address"
          />
        </View>

        <View style={styles.section}>
          <AppText variant="label">{t('checkout.payment')}</AppText>
          <View
            style={[styles.payment, { borderColor: colors.text }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: true }}
          >
            <AppText variant="subtitle">{t('checkout.cod')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('checkout.codHint')}
            </AppText>
          </View>
        </View>

        {totals ? (
          <View style={styles.section}>
            <AppText variant="label">{t('checkout.summary')}</AppText>
            {cart.data?.lines.map(line => (
              <View key={line.variantId} style={styles.line}>
                <AppText style={styles.flex} numberOfLines={1}>
                  {line.quantity} × {line.title}
                </AppText>
                <AppText variant="price">
                  {format.money(
                    money(
                      lineTotalMinor({
                        unitPriceMinor: line.unitPrice.amountMinor,
                        quantity: line.quantity,
                      }),
                      currency,
                    ),
                  )}
                </AppText>
              </View>
            ))}
            <OrderTotals {...totals} currency={currency} />
          </View>
        ) : null}
      </ScrollView>

      <GlassActionBar>
        {placeOrder.isError ? (
          <AppText tone="danger" accessibilityRole="alert" testID="checkout-error">
            {orderErrorMessage(placeOrder.error)}
          </AppText>
        ) : !checksSettled && !killed ? (
          <AppText variant="caption" tone="muted" testID="checkout-verifying">
            {t('checkout.verifying')}
          </AppText>
        ) : null}
        <Button
          title={
            totals
              ? t('checkout.placeOrder', {
                  total: format.money(money(totals.totalMinor, currency)),
                })
              : t('bag.checkout')
          }
          disabled={!canPlace}
          loading={placeOrder.isPending}
          onPress={place}
          testID="checkout-place-order"
        />
      </GlassActionBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.gutter, gap: spacing.xxl, paddingBottom: spacing.xxl },
  section: { gap: spacing.md },
  list: { gap: spacing.md },
  payment: { padding: spacing.lg, borderWidth: 1.5, borderRadius: radius.sm, gap: spacing.xxs },
  line: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
