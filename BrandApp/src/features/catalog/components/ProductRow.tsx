import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { AppText } from '@/shared/ui/AppText';
import { radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';

import type { ProductSummary } from '../model/types';

interface Props {
  product: ProductSummary;
  onPress: (productId: string) => void;
  /** Trailing control supplied by the caller (e.g. the wishlist button). */
  accessory?: ReactNode;
}

export const PRODUCT_ROW_HEIGHT = 112;

export const ProductRow = React.memo(function ProductRowView({
  product,
  onPress,
  accessory,
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const format = useFormatters();
  const price = format.money(product.price);
  return (
    <View style={styles.row}>
      <View style={[styles.card, frosted]}>
        <Pressable
          style={styles.main}
          onPress={() => onPress(product.id)}
          accessibilityRole="button"
          accessibilityLabel={t('shop.productA11y', {
            title: product.title,
            price,
            seller: product.sellerName,
          })}
          accessibilityHint={product.inStock ? undefined : t('shop.outOfStock')}
          testID={`product-row-${product.id}`}
        >
          {product.thumbnailUrl ? (
            <Image
              source={{ uri: product.thumbnailUrl }}
              style={[styles.image, { backgroundColor: colors.surface }]}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View style={[styles.image, { backgroundColor: colors.surface }]} />
          )}
          <View style={styles.text}>
            <AppText numberOfLines={2}>{product.title}</AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {t('shop.bySeller', { seller: product.sellerName })}
            </AppText>
            <AppText variant="subtitle">{price}</AppText>
            {product.inStock ? null : (
              <AppText variant="caption" tone="danger">
                {t('shop.outOfStock')}
              </AppText>
            )}
          </View>
        </Pressable>
        {accessory}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    height: PRODUCT_ROW_HEIGHT,
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  image: { width: 66, height: 88, borderRadius: radius.sm },
  text: { flex: 1, gap: 2 },
});
