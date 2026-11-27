import { beforeEach, describe, expect, it, vi } from 'vitest';

import { facetLabel, inStockLabel, ratingLabel } from './facets';
import { addSearch, addViewed, clearSearches, mergeViewed, readSearches, readViewed, removeSearch, syncViewed } from './recent';
import { facets } from './schemas';
import { filtersFromParams, paramsFromFilters } from './shopUrl';

beforeEach(() => localStorage.clear());

describe('facet chip labels', () => {
  it('shows counts', () => {
    expect(facetLabel('M', 12)).toBe('M (12)');
    expect(ratingLabel(4, 30)).toBe('4★ & above (30)');
    expect(inStockLabel(7)).toBe('In stock only (7)');
  });
  it('validates the counted facet shape', () => {
    const body = { sizes: [{ value: 'M', count: 12 }], colours: [], brands: [{ id: 'b', name: 'Indigo', count: 3 }], priceRange: null, ratings: [{ minRating: 4, count: 5 }], inStockCount: 9 };
    expect(facets.parse(body).sizes[0]).toEqual({ value: 'M', count: 12 });
    expect(() => facets.parse({ ...body, sizes: ['M'] })).toThrow();
  });
});

describe('recent searches', () => {
  it('keeps the newest 10, de-duplicates ignoring case, removes and clears', () => {
    for (let i = 1; i <= 12; i++) addSearch(`term ${i}`);
    expect(readSearches()).toHaveLength(10);
    expect(readSearches()[0]).toBe('term 12');
    addSearch('TERM 5');
    expect(readSearches()[0]).toBe('TERM 5');
    expect(readSearches().filter(s => s.toLowerCase() === 'term 5')).toHaveLength(1);
    expect(removeSearch('TERM 5')).not.toContain('TERM 5');
    expect(clearSearches()).toEqual([]);
    expect(readSearches()).toEqual([]);
  });
  it('ignores too-short terms and survives blocked or corrupt storage', () => {
    addSearch(' a ');
    expect(readSearches()).toEqual([]);
    localStorage.setItem('brandapp.recentSearches', '{not json');
    expect(readSearches()).toEqual([]);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => addSearch('kurta')).not.toThrow();
    vi.restoreAllMocks();
  });
});

describe('recently viewed', () => {
  it('records newest first, max 20, no duplicates', () => {
    for (let i = 1; i <= 25; i++) addViewed(`p${i}`);
    addViewed('p20');
    const list = readViewed();
    expect(list).toHaveLength(20);
    expect(list[0]).toBe('p20');
    expect(new Set(list).size).toBe(20);
  });
  it('merges device and server lists', () => {
    expect(mergeViewed(['a', 'b'], ['b', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd']);
    expect(mergeViewed(Array.from({ length: 15 }, (_, i) => `l${i}`), Array.from({ length: 15 }, (_, i) => `s${i}`))).toHaveLength(20);
  });
  it('uploads device views then stores the merged list; falls back to the device list offline', async () => {
    addViewed('x');
    addViewed('y');
    const upload = vi.fn(async () => undefined);
    const merged = await syncViewed(upload, async () => ['y', 'z']);
    expect(upload).toHaveBeenCalledWith(['y', 'x']);
    expect(merged).toEqual(['y', 'x', 'z']);
    expect(readViewed()).toEqual(['y', 'x', 'z']);
    expect(await syncViewed(async () => { throw new Error('offline'); }, async () => { throw new Error('offline'); })).toEqual(['y', 'x', 'z']);
  });
});

describe('shop URL state', () => {
  it('round-trips filters and drops defaults', () => {
    const f = filtersFromParams(new URLSearchParams('q=kurta&size=M,L&rating=4&stock=1&sort=discount&cat=c1'));
    expect(f).toMatchObject({ search: 'kurta', sizes: ['M', 'L'], minRating: 4, inStock: true, sort: 'discount', categoryId: 'c1' });
    expect(paramsFromFilters(f).toString()).toBe(new URLSearchParams('q=kurta&cat=c1&size=M,L&sort=discount&rating=4&stock=1').toString());
    expect(paramsFromFilters(filtersFromParams(new URLSearchParams())).toString()).toBe('');
  });
  it('defaults to relevance when searching and ignores relevance otherwise', () => {
    expect(filtersFromParams(new URLSearchParams('q=kurta')).sort).toBe('relevance');
    expect(filtersFromParams(new URLSearchParams('sort=relevance')).sort).toBe('newest');
    expect(filtersFromParams(new URLSearchParams('sort=bogus')).sort).toBe('newest');
  });
});
