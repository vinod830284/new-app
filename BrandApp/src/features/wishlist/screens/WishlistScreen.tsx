import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, useWindowDimensions } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { ProductCard, useProductSummaries, type ProductSummary } from '@/features/catalog';
import { AppHeader } from '@/shared/ui/AppHeader';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { layout, spacing } from '@/shared/theme/tokens';

import { SaveButton } from '../components/SaveButton';
import { useWishlistIds } from '../hooks/wishlistQueries';

const GAP = spacing.md;

/** Saved products, newest first, in the same grid as the shop. Unavailable products are left out. */
export function WishlistScreen({ onOpenProduct }: { onOpenProduct: (productId: string) => void }) {
  const { t } = useTranslation();
  const barInset = useFloatingBarInset();
  const { columns } = useAppConfig('listing');
  const { width } = useWindowDimensions();
  const ids = useWishlistIds();
  const products = useProductSummaries(ids.data);
  const query = ids.isError ? ids : products;
  const cardWidth = (width - layout.gutter * 2 - GAP * (columns - 1)) / columns;
  const count = products.data?.length ?? 0;

  const renderItem = useCallback(
    ({ item }: { item: ProductSummary }) => (
      <ProductCard
        product={item}
        width={cardWidth}
        onPress={onOpenProduct}
        accessory={<SaveButton productId={item.id} variant="overlay" />}
      />
    ),
    [cardWidth, onOpenProduct],
  );

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader
        variant="large"
        title={t('wishlist.title')}
        subtitle={count ? t('wishlist.count', { count }) : undefined}
      />
      <FlatList
        key={`wishlist-${columns}`}
        testID="wishlist-screen"
        data={products.data ?? []}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.row : undefined}
        contentContainerStyle={[styles.content, { paddingBottom: barInset + spacing.xxl }]}
        ListEmptyComponent={
          ids.isPending || products.isPending ? (
            <LoadingState label={t('common.loading')} />
          ) : query.isError ? (
            <ErrorState
              title={t('common.somethingWentWrong')}
              message={toUserMessage(query.error)}
              retryLabel={t('common.tryAgain')}
              onRetry={() => {
                query.refetch().catch(() => undefined);
              }}
            />
          ) : (
            <EmptyState title={t('wishlist.emptyTitle')} message={t('wishlist.emptyMessage')} />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.md, paddingBottom: spacing.xxl },
  row: { gap: GAP, paddingHorizontal: layout.gutter, marginBottom: spacing.md },
});
