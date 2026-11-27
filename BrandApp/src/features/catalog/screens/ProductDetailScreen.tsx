import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { GlassActionBar } from '@/shared/ui/GlassActionBar';
import { ChoiceChips } from '@/shared/ui/ChoiceChips';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { layout, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { PriceTag, RatingChip } from '../components/PriceTag';
import { useProduct } from '../hooks/catalogQueries';
import { useRecordRecentlyViewed } from '../hooks/recentlyViewedHooks';
import { sizeChartFor } from '../model/sizeOrder';
import { selectVariant, sizeOptions } from '../model/variantSelection';

interface Props {
  /** Already validated by the route adapter; may still not exist (or no longer be visible). */
  productId: string;
  renderAccessory?: (productId: string) => ReactNode;
  /**
   * Purchase bar, composed in by navigation (the bag lives in another feature). Gets the chosen
   * variant, or undefined until a size is picked.
   */
  renderPurchaseBar?: (variant: { id: string; stock: number } | undefined) => ReactNode;
  onBack: () => void;
}

const LOW_STOCK = 5;

export function ProductDetailScreen({
  productId,
  renderAccessory,
  renderPurchaseBar,
  onBack,
}: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const format = useFormatters();
  const { width } = useWindowDimensions();
  const { data: product, error, isPending, isError, refetch } = useProduct(productId);
  const [colour, setColour] = useState<string | undefined>();
  const [size, setSize] = useState<string | undefined>();
  const [imageIndex, setImageIndex] = useState(0);
  useRecordRecentlyViewed(product?.id);

  useEffect(() => {
    if (product) {
      analytics.track('product_viewed', { category_id: product.categoryId });
    }
  }, [product]);

  const colours = useMemo(
    () => [...new Set(product?.variants.map(v => v.colour) ?? [])],
    [product],
  );
  const activeColour = colour ?? colours[0];
  const sizes = useMemo(
    () => (product ? sizeOptions(product.variants, activeColour) : []),
    [product, activeColour],
  );
  const variant = product ? selectVariant(product.variants, activeColour, size) : undefined;

  const header = (
    <AppHeader
      variant="compact"
      title={t('product.title')}
      onBack={onBack}
      backLabel={t('common.back')}
      actions={product ? renderAccessory?.(product.id) : undefined}
    />
  );

  if (isPending || isError || !product) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        {header}
        {isPending ? (
          <LoadingState label={t('common.loading')} />
        ) : isError ? (
          <ErrorState
            title={t('common.somethingWentWrong')}
            message={toUserMessage(error)}
            retryLabel={t('common.tryAgain')}
            onRetry={() => {
              refetch().catch(() => undefined);
            }}
          />
        ) : (
          <EmptyState title={t('product.notFoundTitle')} message={t('product.notFoundMessage')} />
        )}
      </Screen>
    );
  }

  const stockText = !variant
    ? t('product.chooseSize')
    : variant.stock === 0
    ? t('product.outOfStock')
    : variant.stock <= LOW_STOCK
    ? t('product.onlyLeft', { count: variant.stock })
    : t('product.inStock');
  const imageHeight = width / layout.productImageRatio;

  return (
    <Screen edges={['left', 'right']}>
      {header}
      <ScrollView testID="product-detail" contentContainerStyle={styles.scroll}>
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={e =>
              setImageIndex(Math.round(e.nativeEvent.contentOffset.x / Math.max(width, 1)))
            }
          >
            {product.imageUrls.map((url, index) => (
              <Image
                key={index} // photos may be large data URIs: never use them as keys
                source={{ uri: url }}
                style={{ width, height: imageHeight, backgroundColor: colors.surfaceAlt }}
                accessible
                accessibilityLabel={t('product.imageA11y', {
                  index: index + 1,
                  count: product.imageUrls.length,
                })}
                accessibilityIgnoresInvertColors
              />
            ))}
          </ScrollView>
          {product.imageUrls.length > 1 ? (
            <View style={styles.dots} accessible={false}>
              {product.imageUrls.map((url, index) => (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    { backgroundColor: index === imageIndex ? colors.text : colors.border },
                  ]}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.titleBlock}>
            <AppText variant="label" tone="muted">
              {product.sellerName}
            </AppText>
            <AppText variant="title" accessibilityRole="header">
              {product.title}
            </AppText>
            <View testID="product-price">
              <PriceTag price={variant?.price ?? product.price} mrp={product.mrp} size="lg" />
            </View>
            <RatingChip average={product.rating.average} count={product.rating.count} />
          </View>

          {colours.length > 1 ? (
            <View style={styles.section}>
              <AppText variant="label">{t('product.colour')}</AppText>
              <ChoiceChips
                label={t('product.colour')}
                choices={colours.map(c => ({ value: c, label: c }))}
                value={activeColour ?? ''}
                onChange={next => {
                  setColour(next);
                  setSize(undefined); // stock differs per colour
                }}
                testID="product-colour"
              />
            </View>
          ) : null}

          <View style={styles.section}>
            <AppText variant="label">{t('product.size')}</AppText>
            <ChoiceChips
              label={t('product.size')}
              choices={sizes.map(option => ({
                value: option.size,
                label: format.size(option.size, sizeChartFor(option.size)),
                disabled: !option.inStock,
              }))}
              value={size ?? ''}
              onChange={setSize}
              testID="product-size"
            />
            <AppText
              variant="caption"
              tone={variant?.stock === 0 ? 'danger' : 'muted'}
              accessibilityLiveRegion="polite"
              testID="product-stock"
            >
              {stockText}
            </AppText>
          </View>

          <View style={[styles.section, styles.description, { borderTopColor: colors.border }]}>
            <AppText variant="label">{t('product.details')}</AppText>
            <AppText tone="muted">{product.description}</AppText>
          </View>
        </View>
      </ScrollView>

      <GlassActionBar row>
        {renderPurchaseBar ? (
          renderPurchaseBar(variant ? { id: variant.id, stock: variant.stock } : undefined)
        ) : (
          <Button
            title={t('product.addToBag')}
            disabled
            flex
            accessibilityHint={t('product.addToBagSoon')}
            testID="product-add-to-bag"
          />
        )}
      </GlassActionBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing.xxl },
  dots: {
    position: 'absolute',
    bottom: spacing.md,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  body: { padding: layout.gutter, gap: spacing.xl },
  titleBlock: { gap: spacing.xs },
  section: { gap: spacing.md },
  description: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xl },
});
