import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { toUserMessage } from '@/core/errors/userMessage';
import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import type { HomeQuery } from '@/core/remoteConfig/remoteConfig.schema';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { ChoiceChips, type Choice } from '@/shared/ui/ChoiceChips';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { IconButton } from '@/shared/ui/IconButton';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { layout, spacing } from '@/shared/theme/tokens';

import { FilterDrawer } from '../components/filters/FilterDrawer';
import { HomeSections } from '../components/HomeSections';
import { ProductCard } from '../components/ProductCard';
import { PRODUCT_ROW_HEIGHT, ProductRow } from '../components/ProductRow';
import { SearchEmptyHelp } from '../components/SearchEmptyHelp';
import { SortSheet, type SortOption } from '../components/SortSheet';
import { useCatalogFacets, useCategories, useProductList } from '../hooks/catalogQueries';
import { useRecentlyViewedSync } from '../hooks/recentlyViewedHooks';
import { useShopIntentStore } from '../model/shopIntentStore';
import {
  activeFilterCount,
  EMPTY_FILTERS,
  priceBuckets,
  isBrowsing,
  pruneToFacets,
  resolveSort,
  sortOptionsFor,
  stateFromHomeQuery,
  stateFromIntent,
  toProductFilters,
  type ShopFilterState,
} from '../model/shopFilters';
import type { ProductSummary } from '../model/types';

interface Props {
  onOpenProduct: (productId: string) => void;
  /** Opens the search screen (the home search bar and the header search icon). */
  onOpenSearch: () => void;
  /** Composed in by navigation (e.g. the wishlist button) so catalog doesn't depend on wishlist. */
  renderProductAccessory?: (product: ProductSummary) => ReactNode;
}

const ALL = 'all';
const GRID_GAP = spacing.md;

/**
 * Buyer home. Layout (grid/list, columns, page size), sort options and filters all come from the
 * app config (`listing`); copy from translations + API string overrides.
 */
export function ShopScreen({ onOpenProduct, onOpenSearch, renderProductAccessory }: Props) {
  const { t, i18n } = useTranslation();
  const barInset = useFloatingBarInset();
  const listing = useAppConfig('listing');
  const { width } = useWindowDimensions();
  const [state, setState] = useState<ShopFilterState>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const search = state.search;
  useRecentlyViewedSync();

  // A search / category / brand chosen on the search screen arrives as an intent (consumed once).
  const intent = useShopIntentStore(s => s.intent);
  useEffect(() => {
    if (!intent) return;
    setState(stateFromIntent(intent));
    useShopIntentStore.getState().consume();
  }, [intent]);

  const buckets = useMemo(() => priceBuckets(listing.filters), [listing.filters]);
  const filters = useMemo(
    () => toProductFilters({ ...state, search }, buckets),
    [state, search, buckets],
  );
  const categories = useCategories();
  const facets = useCatalogFacets(state.categoryId, search);
  const list = useProductList(filters, listing.pageSize);

  // Selections the new category doesn't offer would silently empty the list: drop them.
  useEffect(() => {
    if (facets.data) {
      const facetData = facets.data;
      setState(current => pruneToFacets(current, facetData));
    }
  }, [facets.data]);

  // Analytics: once per settled filter change (never the search text itself).
  const isFirst = useRef(true);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    analytics.track('product_list_filtered', {
      filters: activeFilterCount(state) + (filters.categoryId ? 1 : 0) + (filters.search ? 1 : 0),
      sort: resolveSort(state),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- track only when the query changes
  }, [filters]);

  const update = useCallback(
    (patch: Partial<ShopFilterState>) => setState(s => ({ ...s, ...patch })),
    [],
  );

  const grid = listing.layout === 'grid';
  const columns = grid ? listing.columns : 1;
  const cardWidth = (width - layout.gutter * 2 - GRID_GAP * (columns - 1)) / columns;

  const renderItem = useCallback(
    ({ item }: { item: ProductSummary }) =>
      grid ? (
        <ProductCard
          product={item}
          width={cardWidth}
          onPress={onOpenProduct}
          accessory={renderProductAccessory?.(item)}
        />
      ) : (
        <ProductRow
          product={item}
          onPress={onOpenProduct}
          accessory={renderProductAccessory?.(item)}
        />
      ),
    [grid, cardWidth, onOpenProduct, renderProductAccessory],
  );

  const categoryChoices: Choice<string>[] = [
    { value: ALL, label: t('shop.allCategories') },
    ...(categories.data ?? []).map(c => ({ value: c.id, label: c.name })),
  ];
  const filterCount = activeFilterCount(state);
  const browsing = isBrowsing(state);
  const searching = state.search.trim().length > 0;
  const sortOptions = useMemo(
    () =>
      sortOptionsFor(
        listing.sortOptions.map(
          (option): SortOption => ({
            id: option.id,
            label: i18n.exists(option.labelKey) ? t(option.labelKey as never) : option.id,
          }),
        ),
        searching,
        { id: 'relevance', label: t('shop.sort.relevance') } satisfies SortOption,
      ),
    [listing.sortOptions, searching, t, i18n],
  );
  const sort = resolveSort(state);
  const { colors } = useTheme();
  const frosted = useFrosted();
  const openQuery = useCallback(
    (query: HomeQuery) => {
      setState(stateFromHomeQuery(query, buckets));
      analytics.track('product_list_filtered', {
        filters: query.categoryId ? 1 : 0,
        sort: query.sort ?? 'newest',
      });
    },
    [buckets],
  );

  const header = (
    <View style={styles.listHeader}>
      <View style={styles.searchRow}>
        <Pressable
          onPress={onOpenSearch}
          accessibilityRole="search"
          accessibilityLabel={
            searching ? t('shop.searchingFor', { query: state.search }) : t('shop.search')
          }
          style={[styles.searchPill, frosted]}
          testID="shop-search-pill"
        >
          <Icon name="search" color={colors.textMuted} size={18} />
          <AppText tone={searching ? 'default' : 'muted'} numberOfLines={1} style={styles.flex}>
            {searching ? state.search : t('home.searchPlaceholder')}
          </AppText>
        </Pressable>
        {searching ? (
          <IconButton
            icon="close"
            label={t('shop.clearSearch')}
            onPress={() =>
              update({ search: '', sort: state.sort === 'relevance' ? undefined : state.sort })
            }
            testID="shop-search-clear"
          />
        ) : null}
      </View>
      {browsing ? (
        <>
          <HomeSections
            onOpenQuery={openQuery}
            onOpenProduct={onOpenProduct}
            renderProductAccessory={renderProductAccessory}
          />
          <AppText variant="subtitle" accessibilityRole="header" style={styles.search}>
            {t('home.allProducts')}
          </AppText>
        </>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" // first tap selects even while the search keyboard is up
          contentContainerStyle={styles.categories}
        >
          <ChoiceChips
            label={t('shop.category')}
            choices={categoryChoices}
            value={state.categoryId ?? ALL}
            onChange={value => update({ categoryId: value === ALL ? undefined : value })}
            testID="shop-category"
          />
        </ScrollView>
      )}
    </View>
  );

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader
        // Compact like large marketplaces: the space goes to search, categories and offers.
        variant="compact"
        title={t('shop.title')}
        actions={
          <>
            <IconButton
              icon="search"
              label={t('shop.search')}
              onPress={onOpenSearch}
              testID="shop-search-toggle"
            />
            <IconButton
              icon="sort"
              label={t('shop.openSort')}
              onPress={() => setSortOpen(true)}
              testID="shop-sort-toggle"
            />
            <IconButton
              icon="filter"
              label={
                filterCount ? t('shop.filtersCount', { count: filterCount }) : t('shop.openFilters')
              }
              badge={filterCount > 0}
              onPress={() => {
                setFiltersOpen(true);
                analytics.track('filters_drawer_opened', {});
              }}
              testID="shop-filters-toggle"
            />
          </>
        }
      />
      <FlatList
        key={`${listing.layout}-${columns}`} // numColumns can't change on the fly
        testID="shop-screen"
        data={list.data ?? []}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.row : undefined}
        contentContainerStyle={[styles.content, { paddingBottom: barInset + spacing.xxl }]}
        getItemLayout={
          grid
            ? undefined
            : (_, index) => ({
                length: PRODUCT_ROW_HEIGHT,
                offset: PRODUCT_ROW_HEIGHT * index,
                index,
              })
        }
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) {
            list.fetchNextPage().catch(() => undefined);
          }
        }}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingState label={t('common.loading')} />
          ) : list.isError ? (
            <ErrorState
              title={t('common.somethingWentWrong')}
              message={toUserMessage(list.error)}
              retryLabel={t('common.tryAgain')}
              onRetry={() => {
                list.refetch().catch(() => undefined);
              }}
            />
          ) : (
            <>
              <EmptyState title={t('shop.emptyTitle')} message={t('shop.emptyMessage')} />
              {searching ? (
                <SearchEmptyHelp
                  query={state.search}
                  onSearch={query => setState(stateFromIntent({ kind: 'search', search: query }))}
                  onOpenCategory={categoryId =>
                    setState(stateFromIntent({ kind: 'category', categoryId }))
                  }
                />
              ) : null}
            </>
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <LoadingState label={t('common.loading')} />
          ) : list.isFetchNextPageError ? (
            // A failed next page is shown with a retry, never silently dropped.
            <ErrorState
              title={t('common.somethingWentWrong')}
              message={toUserMessage(list.error)}
              retryLabel={t('common.tryAgain')}
              onRetry={() => {
                list.fetchNextPage().catch(() => undefined);
              }}
            />
          ) : undefined
        }
      />
      <SortSheet
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        options={sortOptions}
        value={sort}
        onChange={value => update({ sort: value })}
      />
      <FilterDrawer
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        listing={listing}
        facets={facets.data}
        state={state}
        onChange={update}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listHeader: { gap: spacing.md, paddingBottom: spacing.lg },
  search: { paddingHorizontal: layout.gutter },
  flex: { flex: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', paddingRight: layout.gutter },
  searchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: layout.gutter,
    paddingHorizontal: spacing.lg,
    minHeight: 46,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
  },
  categories: { paddingHorizontal: layout.gutter },
  content: { paddingBottom: spacing.xxl },
  row: { gap: GRID_GAP, paddingHorizontal: layout.gutter, marginBottom: spacing.md },
});
