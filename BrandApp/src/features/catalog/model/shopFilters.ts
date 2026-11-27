import type { FilterConfig } from '@/core/remoteConfig/remoteConfig.schema';

import type { CatalogFacets, ProductFilters, ProductSort } from './types';

/**
 * Shop filter state → repository query, driven by the filter DEFINITIONS from the app config
 * (`listing.filters`). Pure functions: screens stay thin and this logic is unit-tested.
 * Money is in paise (integer minor units), never rupees.
 */
export type MultiField = 'sizes' | 'colours' | 'brands';
export type PriceBucket = Extract<FilterConfig, { type: 'buckets' }>['buckets'][number];

export interface ShopFilterState {
  categoryId?: string;
  search: string;
  /** Selected values per multi-select field (sizes, colours, brand ids). */
  multi: Partial<Record<MultiField, string[]>>;
  /** Selected price bucket id from the config, if any. */
  priceBucket?: string;
  /** "4★ & above" → 4. */
  minRating?: number;
  inStockOnly?: boolean;
  /** undefined = the default: relevance while searching, newest otherwise. */
  sort?: ProductSort;
}

export const EMPTY_FILTERS: ShopFilterState = { search: '', multi: {} };

/** The sort actually used: the shopper's choice (relevance only counts while searching) or the default. */
export function resolveSort(state: Pick<ShopFilterState, 'search' | 'sort'>): ProductSort {
  const searching = state.search.trim().length > 0;
  if (state.sort && (state.sort !== 'relevance' || searching)) return state.sort;
  return searching ? 'relevance' : 'newest';
}

/** Sort options to offer: the configured ones, plus "relevance" (first) only while searching. */
export function sortOptionsFor<T extends { id: ProductSort }>(
  configured: readonly T[],
  searching: boolean,
  relevance: T,
): T[] {
  const rest = configured.filter(option => option.id !== 'relevance');
  return searching ? [relevance, ...rest] : rest;
}

/** What the search screen asks the shop list to show. */
export type ShopIntent =
  | { kind: 'search'; search: string }
  | { kind: 'category'; categoryId: string }
  | { kind: 'brand'; brandId: string };

export function stateFromIntent(intent: ShopIntent): ShopFilterState {
  switch (intent.kind) {
    case 'search':
      return { ...EMPTY_FILTERS, search: intent.search.trim() };
    case 'category':
      return { ...EMPTY_FILTERS, categoryId: intent.categoryId };
    case 'brand':
      return { ...EMPTY_FILTERS, multi: { brands: [intent.brandId] } };
  }
}

/** Price buckets from the config's `price` filter (empty when the config has none). */
export function priceBuckets(filters: readonly FilterConfig[]): PriceBucket[] {
  const price = filters.find(f => f.type === 'buckets');
  return price?.type === 'buckets' ? price.buckets : [];
}

/** A stable, minimal query (sorted arrays, no empty fields) so equal filters share a cache entry. */
export function toProductFilters(
  state: ShopFilterState,
  buckets: readonly PriceBucket[],
): ProductFilters {
  const search = state.search.trim();
  const bucket = buckets.find(b => b.id === state.priceBucket);
  const multi: Partial<Record<MultiField, string[]>> = {};
  for (const field of ['sizes', 'colours', 'brands'] as const) {
    const values = state.multi[field];
    if (values?.length) multi[field] = [...values].sort();
  }
  return {
    ...(state.categoryId ? { categoryId: state.categoryId } : {}),
    ...(search ? { search } : {}),
    ...multi,
    ...(bucket?.minMinor !== undefined ? { minPriceMinor: bucket.minMinor } : {}),
    ...(bucket?.maxMinor !== undefined ? { maxPriceMinor: bucket.maxMinor } : {}),
    ...(state.minRating ? { minRating: state.minRating } : {}),
    ...(state.inStockOnly ? { inStock: true } : {}),
    sort: resolveSort({ ...state, search }),
  };
}

/** Number of refinements in the drawer (shown as a badge on the filter button). */
export function activeFilterCount(state: ShopFilterState): number {
  const multi = Object.values(state.multi).reduce((n, values) => n + (values?.length ?? 0), 0);
  return (
    multi + (state.priceBucket ? 1 : 0) + (state.minRating ? 1 : 0) + (state.inStockOnly ? 1 : 0)
  );
}

/** The drawer's "Clear all": every refinement, keeping category, search and sort. */
export const CLEARED_REFINEMENTS: Pick<
  ShopFilterState,
  'multi' | 'priceBucket' | 'minRating' | 'inStockOnly'
> = { multi: {}, priceBucket: undefined, minRating: undefined, inStockOnly: undefined };

/** The values a multi field can take right now (from facets). */
export function facetValues(facets: CatalogFacets, field: MultiField): string[] {
  return field === 'brands' ? facets.brands.map(b => b.id) : facets[field].map(f => f.value);
}

/** Drops selections the category no longer offers (e.g. waist sizes after leaving Jeans). */
export function pruneToFacets(state: ShopFilterState, facets: CatalogFacets): ShopFilterState {
  let changed = false;
  const multi: Partial<Record<MultiField, string[]>> = {};
  for (const [field, values] of Object.entries(state.multi) as [MultiField, string[]][]) {
    const allowed = facetValues(facets, field);
    const kept = values.filter(v => allowed.includes(v));
    if (kept.length !== values.length) changed = true;
    if (kept.length) multi[field] = kept;
  }
  return changed ? { ...state, multi } : state;
}

/**
 * A home block's query (banner / row "See all" / category tile) → shop filter state. Prices map to the
 * closest configured bucket that contains the requested range (filters only offer buckets).
 */
export function stateFromHomeQuery(
  query: {
    categoryId?: string;
    minPriceMinor?: number;
    maxPriceMinor?: number;
    sort?: ProductSort;
  },
  buckets: readonly PriceBucket[],
): ShopFilterState {
  let priceBucket: string | undefined;
  if (query.minPriceMinor !== undefined || query.maxPriceMinor !== undefined) {
    const min = query.minPriceMinor ?? 0;
    const max = query.maxPriceMinor ?? Number.MAX_SAFE_INTEGER;
    const fitting = buckets
      .filter(b => (b.minMinor ?? 0) <= min && (b.maxMinor ?? Number.MAX_SAFE_INTEGER) >= max)
      .sort(
        (a, b) => (a.maxMinor ?? Number.MAX_SAFE_INTEGER) - (b.maxMinor ?? Number.MAX_SAFE_INTEGER),
      );
    priceBucket = fitting[0]?.id;
  }
  return {
    ...EMPTY_FILTERS,
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(priceBucket ? { priceBucket } : {}),
    sort: query.sort ?? 'newest',
  };
}

/** True when nothing narrows the list: the home sections are shown above it. */
export function isBrowsing(state: ShopFilterState): boolean {
  return (
    !state.categoryId &&
    !state.search.trim() &&
    !state.priceBucket &&
    !state.minRating &&
    !state.inStockOnly &&
    (state.sort === undefined || state.sort === 'newest') &&
    Object.values(state.multi).every(values => !values?.length)
  );
}
