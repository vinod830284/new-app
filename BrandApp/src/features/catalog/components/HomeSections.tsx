import React, { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { HomeQuery } from '@/core/remoteConfig/remoteConfig.schema';
import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { onImage, layout, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';
import { AppText } from '@/shared/ui/AppText';

import { useCategories, useProductList, useProductSummaries } from '../hooks/catalogQueries';
import { useRecentlyViewedIds } from '../hooks/recentlyViewedHooks';
import type { ProductSummary } from '../model/types';
import { ProductCard } from './ProductCard';

interface Props {
  onOpenQuery: (query: HomeQuery) => void;
  onOpenProduct: (productId: string) => void;
  renderProductAccessory?: (product: ProductSummary) => ReactNode;
}

/**
 * The buyer home above the catalogue (commerce v1): round category strip, banner carousel and curated
 * product rows. Everything comes from the app config (`home`), so marketing changes it without a release.
 */
export function HomeSections({ onOpenQuery, onOpenProduct, renderProductAccessory }: Props) {
  const { t } = useTranslation();
  const home = useAppConfig('home');
  return (
    <View style={styles.sections}>
      <CategoryStrip template={home.categoryImage} onOpen={id => onOpenQuery({ categoryId: id })} />
      {home.banners.length ? <BannerCarousel banners={home.banners} onOpen={onOpenQuery} /> : null}
      <RecentlyViewedRail
        onOpenProduct={onOpenProduct}
        renderProductAccessory={renderProductAccessory}
      />
      {home.rows.map(row => (
        <ProductRail
          key={row.id}
          title={t(row.titleKey as never)}
          query={row.query}
          limit={row.limit}
          onSeeAll={() => onOpenQuery(row.query)}
          onOpenProduct={onOpenProduct}
          renderProductAccessory={renderProductAccessory}
          testID={`home-row-${row.id}`}
        />
      ))}
    </View>
  );
}

function CategoryStrip({
  template,
  onOpen,
}: {
  template: string;
  onOpen: (categoryId: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const categories = useCategories();
  if (!categories.data?.length) return null;
  return (
    <View style={styles.block}>
      <AppText variant="subtitle" accessibilityRole="header" style={styles.gutter}>
        {t('home.categories')}
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
      >
        {categories.data.map(category => (
          <Pressable
            key={category.id}
            onPress={() => onOpen(category.id)}
            accessibilityRole="button"
            accessibilityLabel={category.name}
            style={({ pressed }) => [styles.stripItem, pressed && styles.pressed]}
            testID={`shop-category-${category.id}`}
          >
            <View
              style={[
                styles.circle,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Image
                source={{ uri: template.replace('{slug}', encodeURIComponent(category.slug)) }}
                style={StyleSheet.absoluteFill}
                accessibilityIgnoresInvertColors
              />
            </View>
            <AppText variant="caption" numberOfLines={1} style={styles.stripLabel}>
              {category.name}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

type Banner = ReturnType<typeof useAppConfig<'home'>>['banners'][number];

function BannerCarousel({
  banners,
  onOpen,
}: {
  banners: Banner[];
  onOpen: (query: HomeQuery) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const cardWidth = width - layout.gutter * 2;
  const [index, setIndex] = useState(0);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / (cardWidth + spacing.md)));
    },
    [cardWidth],
  );
  const list = useRef<FlatList<Banner>>(null);
  return (
    <View style={styles.block}>
      <FlatList
        ref={list}
        horizontal
        data={banners}
        keyExtractor={banner => banner.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + spacing.md}
        decelerationRate="fast"
        onMomentumScrollEnd={onScroll}
        contentContainerStyle={styles.bannerList}
        renderItem={({ item, index: i }) => (
          <Pressable
            onPress={() => onOpen(item.query)}
            accessibilityRole="button"
            accessibilityLabel={t('home.bannerA11y', {
              title: t(item.titleKey as never),
              subtitle: t(item.subtitleKey as never),
            })}
            accessibilityHint={t('home.bannerPosition', { index: i + 1, count: banners.length })}
            style={({ pressed }) => [
              styles.banner,
              { width: cardWidth, backgroundColor: colors.surfaceAlt },
              pressed && styles.pressed,
            ]}
            testID={`home-banner-${item.id}`}
          >
            <Image
              source={{ uri: item.image }}
              style={StyleSheet.absoluteFill}
              accessibilityIgnoresInvertColors
            />
            <View style={[StyleSheet.absoluteFill, styles.bannerScrim]} />
            <View style={styles.bannerText}>
              <AppText variant="label" style={styles.onImageMuted}>
                {t(item.eyebrowKey as never)}
              </AppText>
              <AppText variant="title" style={styles.onImage}>
                {t(item.titleKey as never)}
              </AppText>
              <AppText variant="caption" style={styles.onImageMuted}>
                {t(item.subtitleKey as never)}
              </AppText>
            </View>
          </Pressable>
        )}
      />
      {banners.length > 1 ? (
        <View
          style={styles.dots}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          {banners.map((banner, i) => (
            <View
              key={banner.id}
              style={[
                styles.dot,
                { backgroundColor: i === index ? colors.text : colors.border },
                i === index && styles.dotActive,
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ProductRail({
  title,
  query,
  limit,
  onSeeAll,
  onOpenProduct,
  renderProductAccessory,
  testID,
}: {
  title: string;
  query: HomeQuery;
  limit: number;
  onSeeAll: () => void;
  onOpenProduct: (productId: string) => void;
  renderProductAccessory?: (product: ProductSummary) => ReactNode;
  testID: string;
}) {
  const products = useProductList(query, limit);
  const items = products.data?.slice(0, limit) ?? [];
  if (!products.isPending && items.length === 0) return null;
  return (
    <Rail
      title={title}
      items={items}
      onSeeAll={onSeeAll}
      onOpenProduct={onOpenProduct}
      renderProductAccessory={renderProductAccessory}
      testID={testID}
    />
  );
}

/** "Recently viewed" (this device's list, merged with the server's when signed in); hidden while empty. */
function RecentlyViewedRail({
  onOpenProduct,
  renderProductAccessory,
}: {
  onOpenProduct: (productId: string) => void;
  renderProductAccessory?: (product: ProductSummary) => ReactNode;
}) {
  const { t } = useTranslation();
  const ids = useRecentlyViewedIds();
  const products = useProductSummaries(ids.length ? ids : undefined);
  const items = ids.length ? products.data ?? [] : [];
  if (items.length === 0) return null;
  return (
    <Rail
      title={t('home.recentlyViewed')}
      items={items}
      onOpenProduct={onOpenProduct}
      renderProductAccessory={renderProductAccessory}
      testID="home-row-recent"
    />
  );
}

/** A titled horizontal row of product cards (curated rows and "recently viewed" share it). */
function Rail({
  title,
  items,
  onSeeAll,
  onOpenProduct,
  renderProductAccessory,
  testID,
}: {
  title: string;
  items: ProductSummary[];
  onSeeAll?: () => void;
  onOpenProduct: (productId: string) => void;
  renderProductAccessory?: (product: ProductSummary) => ReactNode;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.block} testID={testID}>
      <View style={[styles.railHead, styles.gutter]}>
        <AppText variant="subtitle" accessibilityRole="header">
          {title}
        </AppText>
        {onSeeAll ? (
          <Pressable
            onPress={onSeeAll}
            accessibilityRole="button"
            accessibilityLabel={`${t('home.seeAll')}: ${title}`}
            hitSlop={8}
          >
            <AppText variant="label">{t('home.seeAll')}</AppText>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        horizontal
        data={items}
        keyExtractor={item => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            width={RAIL_CARD_WIDTH}
            testIDPrefix="home-product"
            onPress={onOpenProduct}
            accessory={renderProductAccessory?.(item)}
          />
        )}
      />
    </View>
  );
}

const RAIL_CARD_WIDTH = 156;
const CIRCLE = 64;

const styles = StyleSheet.create({
  sections: { gap: spacing.xl, paddingBottom: spacing.lg },
  block: { gap: spacing.md },
  gutter: { paddingHorizontal: layout.gutter },
  strip: { paddingHorizontal: layout.gutter, gap: spacing.md },
  stripItem: { width: CIRCLE + 8, alignItems: 'center', gap: spacing.xs },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  stripLabel: { textAlign: 'center' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  bannerList: { paddingHorizontal: layout.gutter, gap: spacing.md },
  banner: { height: 180, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end' },
  bannerScrim: { backgroundColor: onImage.scrim },
  bannerText: { padding: spacing.lg, gap: 2 },
  onImage: { color: onImage.text },
  onImageMuted: { color: onImage.textMuted },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotActive: { width: 18 },
  railHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rail: { paddingHorizontal: layout.gutter, gap: spacing.md },
});
