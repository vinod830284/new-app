import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';

import {
  activeFilterCount,
  CLEARED_REFINEMENTS,
  EMPTY_FILTERS,
  priceBuckets,
  pruneToFacets,
  resolveSort,
  sortOptionsFor,
  stateFromIntent,
  toProductFilters,
  isBrowsing,
  stateFromHomeQuery,
} from './shopFilters';

const buckets = priceBuckets(DEFAULT_REMOTE_CONFIG.listing.filters);

describe('shop filters', () => {
  it('builds a minimal, order-independent query from config buckets', () => {
    expect(toProductFilters(EMPTY_FILTERS, buckets)).toEqual({ sort: 'newest' });
    const a = toProductFilters(
      {
        ...EMPTY_FILTERS,
        search: '  kurta ',
        multi: { sizes: ['M', 'L'] },
        priceBucket: '1000to2000',
      },
      buckets,
    );
    const b = toProductFilters(
      {
        ...EMPTY_FILTERS,
        search: 'kurta',
        multi: { sizes: ['L', 'M'] },
        priceBucket: '1000to2000',
      },
      buckets,
    );
    expect(a).toEqual(b);
    expect(a).toEqual({
      search: 'kurta',
      sizes: ['L', 'M'],
      minPriceMinor: 100_000,
      maxPriceMinor: 199_999,
      sort: 'relevance', // the default while searching
    });
  });

  it('ignores unknown bucket ids (e.g. after a config change)', () => {
    expect(toProductFilters({ ...EMPTY_FILTERS, priceBucket: 'gone' }, buckets)).toEqual({
      sort: 'newest',
    });
  });

  it('config price buckets are contiguous integer paise ranges', () => {
    for (let i = 1; i < buckets.length; i++) {
      expect(buckets[i - 1]!.maxMinor! + 1).toBe(buckets[i]!.minMinor);
    }
  });

  it('counts refinements and prunes ones the category does not offer', () => {
    const state = {
      ...EMPTY_FILTERS,
      multi: { sizes: ['32', 'M'], colours: ['Black'], brands: ['sel_001'] },
      priceBucket: 'over5000',
    };
    expect(activeFilterCount(state)).toBe(5);
    const facets = {
      sizes: [
        { value: 'M', count: 3 },
        { value: 'L', count: 1 },
      ],
      colours: [{ value: 'Black', count: 2 }],
      brands: [{ id: 'sel_002', name: 'Loom & Weave', count: 4 }],
      priceRange: null,
      ratings: [],
      inStockCount: 4,
    };
    const pruned = pruneToFacets(state, facets);
    expect(pruned.multi).toEqual({ sizes: ['M'], colours: ['Black'] });
    expect(pruneToFacets(pruned, facets)).toBe(pruned);
  });
});

describe('sort, search and the v2 refinements', () => {
  it('defaults to relevance while searching, newest otherwise; relevance without search falls back', () => {
    expect(resolveSort({ search: '' })).toBe('newest');
    expect(resolveSort({ search: ' kurta ' })).toBe('relevance');
    expect(resolveSort({ search: 'kurta', sort: 'price_asc' })).toBe('price_asc');
    expect(resolveSort({ search: '', sort: 'relevance' })).toBe('newest');
    expect(resolveSort({ search: '', sort: 'popular' })).toBe('popular');
  });

  it('offers relevance first, only while searching, and never twice', () => {
    const relevance = { id: 'relevance' as const };
    const configured = [
      { id: 'relevance' as const },
      { id: 'popular' as const },
      { id: 'newest' as const },
    ];
    expect(sortOptionsFor(configured, true, relevance).map(o => o.id)).toEqual([
      'relevance',
      'popular',
      'newest',
    ]);
    expect(sortOptionsFor(configured, false, relevance).map(o => o.id)).toEqual([
      'popular',
      'newest',
    ]);
  });

  it('sends rating and stock filters, counts them and clears them with the other refinements', () => {
    const state = { ...EMPTY_FILTERS, minRating: 4, inStockOnly: true, multi: { sizes: ['M'] } };
    expect(toProductFilters(state, buckets)).toEqual({
      sizes: ['M'],
      minRating: 4,
      inStock: true,
      sort: 'newest',
    });
    expect(activeFilterCount(state)).toBe(3);
    const cleared = { ...state, ...CLEARED_REFINEMENTS, search: 'kurta' };
    expect(activeFilterCount(cleared)).toBe(0);
    expect(cleared.search).toBe('kurta');
  });

  it('maps a search-screen choice to a fresh shop state', () => {
    expect(stateFromIntent({ kind: 'search', search: ' kurta ' })).toEqual({
      ...EMPTY_FILTERS,
      search: 'kurta',
    });
    expect(stateFromIntent({ kind: 'category', categoryId: 'cat_jeans' }).categoryId).toBe(
      'cat_jeans',
    );
    expect(stateFromIntent({ kind: 'brand', brandId: 'sel_001' }).multi).toEqual({
      brands: ['sel_001'],
    });
  });

  it('is not "browsing" with a rating or stock filter', () => {
    expect(isBrowsing(EMPTY_FILTERS)).toBe(true);
    expect(isBrowsing({ ...EMPTY_FILTERS, minRating: 3 })).toBe(false);
    expect(isBrowsing({ ...EMPTY_FILTERS, inStockOnly: true })).toBe(false);
  });
});

describe('home blocks → filter state', () => {
  const homeBuckets = [
    { id: 'under1000', maxMinor: 99_999 },
    { id: '1000to2000', minMinor: 100_000, maxMinor: 199_999 },
    { id: 'over5000', minMinor: 500_000 },
  ];
  it('maps a price ceiling to the smallest bucket that contains it', () => {
    expect(
      stateFromHomeQuery({ maxPriceMinor: 99_900, sort: 'price_asc' }, homeBuckets),
    ).toMatchObject({
      priceBucket: 'under1000',
      sort: 'price_asc',
    });
  });
  it('keeps the category and defaults the sort', () => {
    expect(stateFromHomeQuery({ categoryId: 'cat_jeans' }, homeBuckets)).toMatchObject({
      categoryId: 'cat_jeans',
      sort: 'newest',
    });
  });
  it('is browsing only when nothing narrows the list', () => {
    expect(isBrowsing({ search: '', multi: {}, sort: 'newest' })).toBe(true);
    expect(isBrowsing({ search: '  ', multi: { sizes: [] }, sort: 'newest' })).toBe(true);
    expect(isBrowsing({ search: '', multi: {}, sort: 'price_asc' })).toBe(false);
    expect(isBrowsing({ search: '', multi: {}, sort: 'newest', categoryId: 'cat_jeans' })).toBe(
      false,
    );
  });
});
