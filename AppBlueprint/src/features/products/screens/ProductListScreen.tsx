import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItem,
} from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { toUserMessage } from '@/core/errors/userMessage';
import { useFeatureFlag } from '@/core/remoteConfig/useRemoteConfig';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { TextField } from '@/shared/ui/TextField';
import { spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { PAGE_SIZE } from '../model/constants';
import { PRODUCT_ROW_HEIGHT, ProductListItem } from '../components/ProductListItem';
import { useProductList } from '../hooks/productQueries';
import type { ProductSummary } from '../model/types';

const SEARCH_DEBOUNCE_MS = 350;

interface Props {
  /** Navigation is injected by the navigator — the feature does not know routes. */
  onOpenProduct: (productId: number) => void;
}

const keyExtractor = (item: ProductSummary) => String(item.id);
const getItemLayout = (_: ArrayLike<ProductSummary> | null | undefined, index: number) => ({
  length: PRODUCT_ROW_HEIGHT,
  offset: PRODUCT_ROW_HEIGHT * index,
  index,
});

export function ProductListScreen({ onOpenProduct }: Props) {
  const { colors } = useTheme();
  const searchEnabled = useFeatureFlag('productSearch');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchEnabled ? searchInput.trim() : '', SEARCH_DEBOUNCE_MS);

  const {
    data,
    error,
    isPending,
    isError,
    isRefetching,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useProductList(search);

  const handlePress = useCallback(
    (productId: number, position: number) => {
      analytics.track('product_opened', { product_id: productId, position });
      onOpenProduct(productId);
    },
    [onOpenProduct],
  );

  const renderItem = useCallback<ListRenderItem<ProductSummary>>(
    ({ item, index }) => <ProductListItem product={item} position={index} onPress={handlePress} />,
    [handlePress],
  );

  const loadMore = useCallback(() => {
    if (!hasNextPage || isFetchingNextPage) {
      return;
    }
    analytics.track('product_list_paginated', {
      page: Math.ceil((data?.length ?? 0) / PAGE_SIZE) + 1,
    });
    fetchNextPage().catch(() => undefined); // failure is surfaced by the query state + central logging
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, data?.length]);

  const refresh = useCallback(() => {
    refetch().catch(() => undefined); // failure is surfaced by the query state
  }, [refetch]);

  const searchField = searchEnabled ? (
    <View style={styles.search}>
      <TextField
        label="Search products"
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder="e.g. phone"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        testID="product-search"
      />
    </View>
  ) : null;

  if (isPending) {
    return (
      <Screen edges={['left', 'right']}>
        {searchField}
        <LoadingState label="Loading products…" />
      </Screen>
    );
  }

  if (isError && !data) {
    return (
      <Screen edges={['left', 'right']}>
        {searchField}
        <ErrorState message={toUserMessage(error)} onRetry={refresh} />
      </Screen>
    );
  }

  return (
    <Screen edges={['left', 'right']}>
      {searchField}
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={11}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isFetchingNextPage}
            onRefresh={refresh}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title="No products found"
            message={search ? `Nothing matches “${search}”.` : undefined}
          />
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator style={styles.footer} color={colors.primary} />
          ) : undefined
        }
        testID="product-list"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  footer: { paddingVertical: spacing.lg },
});
