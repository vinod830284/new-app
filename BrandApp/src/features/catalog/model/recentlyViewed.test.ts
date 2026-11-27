import {
  MAX_RECENTLY_VIEWED,
  mergeRecentlyViewed,
  pushViewed,
  useRecentlyViewedStore,
} from './recentlyViewed';
import { planRecentlyViewedSync } from './recentlyViewedSync';

const ids = (n: number, prefix = 'p') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('recently viewed', () => {
  it('puts the newest first, moves repeats to the front and caps at 20', () => {
    expect(pushViewed(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    const full = ids(MAX_RECENTLY_VIEWED);
    const next = pushViewed(full, 'new');
    expect(next).toHaveLength(MAX_RECENTLY_VIEWED);
    expect(next[0]).toBe('new');
    expect(next).not.toContain('p19');
  });

  it('merges the server list behind the device list, without duplicates, max 20', () => {
    expect(mergeRecentlyViewed(['a', 'b'], ['b', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd']);
    expect(mergeRecentlyViewed(ids(15), ids(15, 's'))).toHaveLength(MAX_RECENTLY_VIEWED);
    expect(mergeRecentlyViewed([], ['x'])).toEqual(['x']);
  });

  it("uploads signed-out and own views, but never another account's list", () => {
    expect(planRecentlyViewedSync(null, 'usr_1', ['a', 'b'])).toEqual({
      upload: ['a', 'b'],
      base: ['a', 'b'],
    });
    expect(planRecentlyViewedSync('usr_1', 'usr_1', ['a'])).toEqual({ upload: ['a'], base: ['a'] });
    expect(planRecentlyViewedSync('usr_2', 'usr_1', ['a'])).toEqual({ upload: [], base: [] });
  });

  it('the device store records, de-duplicates and replaces', () => {
    const store = useRecentlyViewedStore.getState();
    store.replace([], null);
    store.record('a');
    store.record('b');
    store.record('a');
    expect(useRecentlyViewedStore.getState().ids).toEqual(['a', 'b']);
    store.replace(ids(30), 'usr_1');
    expect(useRecentlyViewedStore.getState().ids).toHaveLength(MAX_RECENTLY_VIEWED);
    expect(useRecentlyViewedStore.getState().owner).toBe('usr_1');
  });
});
