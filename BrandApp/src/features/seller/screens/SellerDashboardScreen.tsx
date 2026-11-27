import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { authService } from '@/features/auth';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';

import { useSellerDashboard } from '../hooks/sellerQueries';

interface Props {
  onAddProduct?: () => void;
  onOpenOrders?: () => void;
}

/** The seller's store at a glance: products, stock, orders to ship and sales (own data only). */
export function SellerDashboardScreen({ onAddProduct, onOpenOrders }: Props) {
  const { t } = useTranslation();
  const barInset = useFloatingBarInset();
  const frosted = useFrosted();
  const format = useFormatters();
  const { data, error, isPending, isError, refetch } = useSellerDashboard();

  const header = (
    <AppHeader variant="large" title={data?.storeName ?? t('seller.dashboardTitle')} />
  );

  if (isPending || isError) {
    return (
      <Screen edges={['left', 'right']}>
        {header}
        {isPending ? (
          <LoadingState label={t('common.loading')} />
        ) : (
          <ErrorState
            title={t('common.somethingWentWrong')}
            message={toUserMessage(error)}
            retryLabel={t('common.tryAgain')}
            onRetry={() => {
              refetch().catch(() => undefined);
            }}
          />
        )}
      </Screen>
    );
  }

  const stats = [
    {
      key: 'openOrders',
      label: t('seller.stats.openOrders'),
      value: format.number(data.openOrders),
    },
    {
      key: 'revenue',
      label: t('seller.stats.revenue'),
      value: format.money(data.revenue, { wholeUnits: true }),
    },
    { key: 'active', label: t('seller.stats.active'), value: format.number(data.products.active) },
    { key: 'draft', label: t('seller.stats.draft'), value: format.number(data.products.draft) },
    { key: 'units', label: t('seller.stats.units'), value: format.number(data.unitsInStock) },
  ];

  return (
    <Screen edges={['left', 'right']}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: barInset + spacing.xxl }]}
        testID="seller-dashboard"
      >
        <AppText tone="muted">{t('seller.dashboardHint')}</AppText>
        <View style={styles.grid}>
          {stats.map(stat => (
            <View key={stat.key} style={[styles.stat, frosted]} testID={`seller-stat-${stat.key}`}>
              <AppText variant="title">{stat.value}</AppText>
              <AppText variant="label" tone="muted">
                {stat.label}
              </AppText>
            </View>
          ))}
        </View>
        <View style={styles.actions}>
          {onAddProduct ? (
            <Button
              title={t('seller.addProduct')}
              onPress={onAddProduct}
              testID="seller-add-product"
            />
          ) : null}
          {onOpenOrders ? (
            <Button
              title={t('seller.viewOrders')}
              variant="secondary"
              onPress={onOpenOrders}
              testID="seller-view-orders"
            />
          ) : null}
          <Button
            title={t('seller.switchToShopping')}
            variant="ghost"
            onPress={() => authService.setRole('buyer')}
            testID="switch-to-buyer"
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.gutter, gap: spacing.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stat: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  actions: { gap: spacing.md },
});
