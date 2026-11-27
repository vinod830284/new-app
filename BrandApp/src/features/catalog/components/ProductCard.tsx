import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { AppText } from '@/shared/ui/AppText';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';

import type { ProductSummary } from '../model/types';
import { PriceTag, RatingChip } from './PriceTag';

interface Props {
  product: ProductSummary;
  onPress: (productId: string) => void;
  /** Overlay in the image's top-right corner (e.g. the wishlist heart). */
  accessory?: ReactNode;
  width: number;
  /** Test id prefix (rails use their own so ids stay unique on the home screen). */
  testIDPrefix?: string;
}

/** Grid card on frosted glass: rounded 3:4 image, uppercase brand, title, price. */
const CARD_PAD = 6;
export const ProductCard = React.memo(function ProductCardView({
  product,
  onPress,
  accessory,
  width,
  testIDPrefix = 'product-row',
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const imageWidth = width - CARD_PAD * 2;
  const format = useFormatters();
  const price = format.money(product.price);
  return (
    <View style={[styles.card, frosted, { width }]}>
      <Pressable
        onPress={() => onPress(product.id)}
        accessibilityRole="button"
        accessibilityLabel={t('shop.productA11y', {
          title: product.title,
          price,
          seller: product.sellerName,
        })}
        accessibilityHint={product.inStock ? undefined : t('shop.outOfStock')}
        testID={`${testIDPrefix}-${product.id}`}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View
          style={[
            styles.imageWrap,
            { height: imageWidth / layout.productImageRatio, backgroundColor: colors.surfaceAlt },
          ]}
        >
          {product.thumbnailUrl ? (
            <Image
              source={{ uri: product.thumbnailUrl }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          ) : null}
          <View style={styles.rating}>
            <RatingChip average={product.rating.average} count={product.rating.count} />
          </View>
          {product.inStock ? null : (
            <View style={[styles.soldOut, { backgroundColor: colors.background }]}>
              <AppText variant="label">{t('shop.outOfStock')}</AppText>
            </View>
          )}
        </View>
        <View style={styles.text}>
          <AppText variant="label" tone="muted" numberOfLines={1}>
            {product.sellerName}
          </AppText>
          <AppText variant="caption" numberOfLines={2}>
            {product.title}
          </AppText>
          <PriceTag price={product.price} mrp={product.mrp} />
        </View>
      </Pressable>
      {accessory ? <View style={styles.accessory}>{accessory}</View> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  card: { padding: CARD_PAD, borderRadius: radius.md + 4, borderWidth: StyleSheet.hairlineWidth },
  imageWrap: { overflow: 'hidden', borderRadius: radius.md },
  soldOut: {
    position: 'absolute',
    left: spacing.sm,
    top: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  text: {
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
    gap: spacing.xxs,
  },
  rating: { position: 'absolute', left: spacing.sm, bottom: spacing.sm },
  accessory: { position: 'absolute', top: CARD_PAD + spacing.xs, right: CARD_PAD + spacing.xs },
});
