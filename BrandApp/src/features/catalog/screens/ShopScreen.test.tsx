import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';

import type { SqlDatabase } from '@/core/database/types';
import { DEFAULT_REMOTE_CONFIG, type RemoteConfig } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase } from '@/test/seededDatabase';

import { useRecentlyViewedStore } from '../model/recentlyViewed';
import { requestShop } from '../model/shopIntentStore';
import { ShopScreen } from './ShopScreen';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

const rowIds = () =>
  screen.queryAllByTestId(/^product-row-/).map(el => String(el.props.testID).slice(12));

async function categoryOf(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { rows } = await mockDb.execute(
    `SELECT DISTINCT category_id FROM products WHERE id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  return new Set(rows.map(r => String(r.category_id)));
}

function renderShop(config: RemoteConfig = DEFAULT_REMOTE_CONFIG) {
  const onOpen = jest.fn();
  const onOpenSearch = jest.fn();
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, { config, source: 'network' });
  renderWithProviders(<ShopScreen onOpenProduct={onOpen} onOpenSearch={onOpenSearch} />, {
    queryClient,
  });
  return { onOpen, onOpenSearch };
}

beforeAll(async () => {
  mockDb = await createSeededDatabase();
  // "Reduce motion" on: the drawer opens/closes without animation (also exercises that path).
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

describe('ShopScreen', () => {
  it('filters by category and size in the drawer, then clears', async () => {
    const { onOpen } = renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));

    fireEvent.press(await screen.findByTestId('shop-category-cat_jeans'));
    await waitFor(async () => expect(await categoryOf(rowIds())).toEqual(new Set(['cat_jeans'])));

    fireEvent.press(screen.getByTestId('shop-filters-toggle'));
    const sizes = await screen.findByTestId('filter-size');
    expect(within(sizes).getByText(/^32 \(\d+\)$/)).toBeOnTheScreen(); // waist sizes for jeans, with counts
    fireEvent.press(screen.getByTestId('filter-size-32'));
    expect(await screen.findByText('Filter (1)')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('shop-filters-clear'));
    expect(await screen.findByText('Filter')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('shop-filters-apply'));
    await waitFor(() => expect(screen.queryByTestId('shop-filters')).toBeNull());

    const first = rowIds()[0]!;
    fireEvent.press(screen.getByTestId(`product-row-${first}`));
    expect(onOpen).toHaveBeenCalledWith(first);
  });

  it('filters by brand (a filter defined only in the config)', async () => {
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    fireEvent.press(screen.getByTestId('shop-filters-toggle'));
    fireEvent.press(await screen.findByTestId('filter-brand-sel_001'));
    await waitFor(async () => {
      const ids = rowIds();
      const { rows } = await mockDb.execute(
        `SELECT DISTINCT seller_id FROM products WHERE id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      expect(rows.map(r => r.seller_id)).toEqual(['sel_001']);
    });
  });

  it('sorts by price from the drawer and shows an empty state for searches with no match', async () => {
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    fireEvent.press(screen.getByTestId('shop-sort-toggle'));
    fireEvent.press(await screen.findByTestId('shop-sort-price_asc'));
    await waitFor(async () => {
      const ids = rowIds();
      const { rows } = await mockDb.execute(
        `SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id
          WHERE p.status = 'active' AND s.status = 'approved'
          ORDER BY p.price_minor ASC, p.id ASC LIMIT ?`,
        [ids.length],
      );
      expect(ids).toEqual(rows.map(r => String(r.id)));
    });
    await waitFor(() => expect(screen.queryByTestId('shop-sort-sheet')).toBeNull()); // closes on choice

    act(() => requestShop({ kind: 'search', search: 'zzz-no-such-product' }));
    expect(await screen.findByText('No products found')).toBeOnTheScreen();
  });

  it('opens the search screen from the home search bar and from the header icon', async () => {
    const { onOpenSearch } = renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    fireEvent.press(screen.getByTestId('shop-search-pill'));
    fireEvent.press(screen.getByTestId('shop-search-toggle'));
    expect(onOpenSearch).toHaveBeenCalledTimes(2);
  });

  it('shows the search it was given, defaults to relevance, and clears back to browsing', async () => {
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    fireEvent.press(screen.getByTestId('shop-sort-toggle'));
    expect(screen.queryByTestId('shop-sort-relevance')).toBeNull(); // only offered while searching
    fireEvent.press(screen.getByTestId('drawer-close'));

    act(() => requestShop({ kind: 'search', search: 'kurta' }));
    await waitFor(() => expect(screen.getByText('kurta')).toBeOnTheScreen());
    await waitFor(async () => {
      const ids = rowIds();
      expect(ids.length).toBeGreaterThan(0);
      expect(await categoryOf(ids)).toEqual(new Set(['cat_kurtas'])); // matched by title or category
    });

    fireEvent.press(screen.getByTestId('shop-sort-toggle'));
    const relevance = await screen.findByTestId('shop-sort-relevance');
    expect(relevance.props.accessibilityState).toMatchObject({ checked: true }); // the default
    fireEvent.press(screen.getByTestId('shop-sort-price_desc'));

    fireEvent.press(screen.getByTestId('shop-search-clear'));
    await waitFor(() => expect(screen.queryByTestId('shop-search-clear')).toBeNull());
    fireEvent.press(screen.getByTestId('shop-sort-toggle'));
    expect(screen.queryByTestId('shop-sort-relevance')).toBeNull();
  });

  it('applies a category or brand chosen on the search screen', async () => {
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    act(() => requestShop({ kind: 'category', categoryId: 'cat_jeans' }));
    await waitFor(async () => expect(await categoryOf(rowIds())).toEqual(new Set(['cat_jeans'])));
    act(() => requestShop({ kind: 'brand', brandId: 'sel_001' }));
    await waitFor(async () => {
      const ids = rowIds();
      const { rows } = await mockDb.execute(
        `SELECT DISTINCT seller_id FROM products WHERE id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      expect(rows.map(r => r.seller_id)).toEqual(['sel_001']);
    });
  });

  it('suggests "did you mean" for an empty search and searches for it when tapped', async () => {
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    act(() => requestShop({ kind: 'search', search: 'kurat' }));
    expect(await screen.findByText('No products found')).toBeOnTheScreen();
    const didYouMean = await screen.findByTestId('search-did-you-mean');
    expect(screen.getByText('Did you mean kurta?')).toBeOnTheScreen();
    expect(screen.getByTestId('search-related-category-cat_jeans')).toBeOnTheScreen();
    fireEvent.press(didYouMean);
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    expect(screen.getByText('kurta')).toBeOnTheScreen();
  });

  it('shows counts on size, colour and brand chips, plus rating and in-stock filters', async () => {
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    fireEvent.press(screen.getByTestId('shop-filters-toggle'));
    const brand = await screen.findByTestId('filter-brand-sel_001');
    expect(brand.props.accessibilityLabel).toMatch(/^Indigo Threads, \d+ products?$/);
    const colourSwatch = await screen.findByTestId('filter-colour-Black');
    expect(colourSwatch.props.accessibilityLabel).toMatch(/^Black, \d+ products?$/);

    const ratingFour = await screen.findByTestId('filter-rating-4');
    expect(ratingFour.props.accessibilityLabel).toMatch(/^4★ & above, \d+ products?$/);
    expect(within(ratingFour).getByText(/^4★ & above \(\d+\)$/)).toBeOnTheScreen();
    fireEvent.press(ratingFour);
    expect(await screen.findByText('Filter (1)')).toBeOnTheScreen();
    await waitFor(async () => {
      const ids = rowIds();
      expect(ids.length).toBeGreaterThan(0);
      const { rows } = await mockDb.execute(
        `SELECT min(rating_avg) AS m FROM products WHERE id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      expect(Number(rows[0]?.m)).toBeGreaterThanOrEqual(4);
    });

    const inStock = screen.getByTestId('filter-instock');
    expect(inStock.props.accessibilityLabel).toMatch(/^In stock only, \d+ products?$/);
    fireEvent(inStock, 'valueChange', true);
    expect(await screen.findByText('Filter (2)')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('shop-filters-clear'));
    expect(await screen.findByText('Filter')).toBeOnTheScreen();
  });

  it('shows a "Recently viewed" row on the home, only once something was viewed', async () => {
    useRecentlyViewedStore.getState().replace([], null);
    renderShop();
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    expect(screen.queryByTestId('home-row-recent')).toBeNull();
    const { rows } = await mockDb.execute(
      `SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id
        WHERE p.status = 'active' AND s.status = 'approved' ORDER BY p.id LIMIT 2`,
    );
    const [first, second] = rows.map(r => String(r.id)) as [string, string];
    act(() => {
      useRecentlyViewedStore.getState().record(first);
      useRecentlyViewedStore.getState().record(second);
    });
    const row = await screen.findByTestId('home-row-recent');
    expect(within(row).getByText('Recently viewed')).toBeOnTheScreen();
    const cards = within(row).getAllByTestId(/^home-product-/);
    expect(cards.map(c => String(c.props.testID))).toEqual([
      `home-product-${second}`,
      `home-product-${first}`,
    ]); // newest first
    useRecentlyViewedStore.getState().replace([], null);
  });

  it('renders only the filters the config lists, in its order, with its labels', async () => {
    renderShop({
      ...DEFAULT_REMOTE_CONFIG,
      strings: { en: { 'shop.colour': 'Shade' } },
      listing: {
        ...DEFAULT_REMOTE_CONFIG.listing,
        filters: [{ id: 'colour', type: 'swatch', field: 'colours', labelKey: 'shop.colour' }],
      },
    });
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0));
    fireEvent.press(screen.getByTestId('shop-filters-toggle'));
    expect(await screen.findByTestId('filter-colour')).toBeOnTheScreen();
    expect(screen.queryByTestId('filter-size')).toBeNull();
    expect(screen.queryByTestId('filter-brand')).toBeNull();
  });
});
