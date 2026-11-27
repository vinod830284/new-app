import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { spacing } from '@/shared/theme/tokens';

import { useAddToCart } from '../hooks/orderQueries';
import { orderErrorMessage } from '../model/orderMessages';

interface Props {
  /** The chosen variant; undefined until a size (and colour) is picked. */
  variant: { id: string; stock: number } | undefined;
  onViewBag: () => void;
}

/** Product page purchase bar: "Add to bag", then "View bag" once added. */
export function AddToBagBar({ variant, onViewBag }: Props) {
  const { t } = useTranslation();
  const add = useAddToCart();
  const added = add.isSuccess && add.variables?.variantId === variant?.id;
  const soldOut = variant !== undefined && variant.stock === 0;
  return (
    <View style={styles.wrap}>
      {add.isError ? (
        <AppText
          variant="caption"
          tone="danger"
          accessibilityRole="alert"
          testID="add-to-bag-error"
        >
          {orderErrorMessage(add.error)}
        </AppText>
      ) : !variant ? (
        <AppText variant="caption" tone="muted">
          {t('product.selectSizeFirst')}
        </AppText>
      ) : added ? (
        <AppText variant="caption" accessibilityLiveRegion="polite" testID="added-to-bag">
          {t('product.addedToBag')}
        </AppText>
      ) : null}
      <View style={styles.buttons}>
        <Button
          title={t('product.addToBag')}
          flex
          disabled={!variant || soldOut}
          loading={add.isPending}
          onPress={() => variant && add.mutate({ variantId: variant.id })}
          testID="product-add-to-bag"
        />
        {added ? (
          <Button
            title={t('product.viewBag')}
            variant="secondary"
            flex
            onPress={onViewBag}
            testID="product-view-bag"
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.md },
});
