import {
  MAX_RECENT_SEARCHES,
  pushRecentSearch,
  removeRecentSearch,
  useRecentSearches,
} from './recentSearches';

describe('recent searches', () => {
  beforeEach(() => useRecentSearches.getState().clear());

  it('keeps the newest first, without duplicates (any case), trimmed and capped at 10', () => {
    expect(pushRecentSearch(['jeans', 'kurta'], '  Kurta  ')).toEqual(['Kurta', 'jeans']);
    let list: string[] = [];
    for (let i = 0; i < 15; i++) list = pushRecentSearch(list, `query ${i}`);
    expect(list).toHaveLength(MAX_RECENT_SEARCHES);
    expect(list[0]).toBe('query 14');
  });

  it('ignores empty and one-letter searches', () => {
    expect(pushRecentSearch(['a b'], ' ')).toEqual(['a b']);
    expect(pushRecentSearch(['a b'], 'x')).toEqual(['a b']);
  });

  it('removes one search or all of them (the store persists them on the device)', () => {
    const { add, remove, clear } = useRecentSearches.getState();
    add('kurta');
    add('jeans');
    expect(useRecentSearches.getState().searches).toEqual(['jeans', 'kurta']);
    remove('jeans');
    expect(useRecentSearches.getState().searches).toEqual(['kurta']);
    expect(removeRecentSearch(['a', 'b'], 'a')).toEqual(['b']);
    clear();
    expect(useRecentSearches.getState().searches).toEqual([]);
  });
});
