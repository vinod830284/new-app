import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { Screen } from '@/shared/ui/Screen';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { useOrder } from '../hooks/orderQueries';
import { displayOrderNumber } from '../model/orderMessages';

interface Props {
  orderId: string;
  onViewOrder: () => void;
  onContinue: () => void;
}

export function OrderPlacedScreen({ orderId, onViewOrder, onContinue }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const format = useFormatters();
  const order = useOrder(orderId).data;
  return (
    <Screen>
      <View style={styles.content} testID="order-placed">
        <View style={[styles.badge, { borderColor: colors.text }]}>
          <Icon name="check" color={colors.text} size={30} />
        </View>
        <AppText variant="display" accessibilityRole="header" style={styles.center}>
          {t('orders.placedTitle')}
        </AppText>
        <AppText tone="muted" style={styles.center}>
          {t('orders.placedMessage')}
        </AppText>
        {order ? (
          <View style={styles.meta}>
            <AppText variant="label" tone="muted">
              {t('orders.orderNumber', { id: displayOrderNumber(order.id) })}
            </AppText>
            <AppText variant="subtitle" testID="order-placed-total">
              {format.money(order.total)}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button title={t('orders.viewOrder')} onPress={onViewOrder} testID="order-placed-view" />
        <Button
          title={t('bag.continueShopping')}
          variant="secondary"
          onPress={onContinue}
          testID="order-placed-continue"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: layout.gutter,
    gap: spacing.md,
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  center: { textAlign: 'center' },
  meta: { alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg },
  actions: { padding: layout.gutter, gap: spacing.md },
});
