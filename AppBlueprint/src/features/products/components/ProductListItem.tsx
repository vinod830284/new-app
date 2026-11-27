import React, { memo } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { formatPrice } from '@/shared/utils/format';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import type { ProductSummary } from '../model/types';

/** Fixed row height enables FlatList.getItemLayout (no async layout measurement). */
export const PRODUCT_ROW_HEIGHT = 88;
const THUMBNAIL_SIZE = 64;

interface Props {
  product: ProductSummary;
  position: number;
  onPress: (productId: number, position: number) => void;
}

/**
 * memo is justified here: rows re-render on every page append/refresh otherwise.
 * It only works because the parent passes a stable `onPress` (useCallback).
 */
export const ProductListItem = memo(function ProductListItemComponent({
  product,
  position,
  onPress,
}: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(product.id, position)}
      accessibilityRole="button"
      accessibilityLabel={`${product.title}, ${formatPrice(product.price)}`}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
          borderBottomColor: colors.border,
        },
      ]}
      testID={`product-row-${product.id}`}
    >
      <Image
        source={{ uri: product.thumbnailUrl, width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE }}
        style={[styles.thumbnail, { backgroundColor: colors.surfaceAlt }]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <View style={styles.text}>
        <AppText numberOfLines={1}>{product.title}</AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {product.category} · ★ {product.rating.toFixed(1)}
        </AppText>
      </View>
      <AppText variant="subtitle">{formatPrice(product.price)}</AppText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    height: PRODUCT_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  thumbnail: { width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, borderRadius: radius.sm },
  text: { flex: 1, gap: spacing.xs },
});
