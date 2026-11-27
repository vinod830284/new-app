import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { SqlDatabase } from '@/core/database/types';
import { a11yProblems } from '@/test/a11y';
import { renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase } from '@/test/seededDatabase';

import { catalogRepository } from '../data';
import { useRecentSearches } from '../model/recentSearches';
import { SearchScreen } from './SearchScreen';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

function renderSearch() {
  const props = { onBack: jest.fn(), onOpenProduct: jest.fn(), onApply: jest.fn() };
  renderWithProviders(<SearchScreen {...props} />);
  return props;
}

const type = (text: string) => fireEvent.changeText(screen.getByTestId('search-input'), text);

beforeAll(async () => {
  mockDb = await createSeededDatabase();
});

beforeEach(() => {
  useRecentSearches.getState().clear();
  jest.restoreAllMocks();
});

describe('SearchScreen', () => {
  it('shows a hint without recent searches and fires no request for 0 or 1 letters', async () => {
    const suggest = jest.spyOn(catalogRepository, 'suggest');
    renderSearch();
    expect(screen.getByTestId('search-hint')).toBeOnTheScreen();
    type('k');
    await act(async () => {
      await new Promise<void>(resolve => setTimeout(resolve, 350));
    });
    expect(suggest).not.toHaveBeenCalled();
  });

  it('debounces typing (~250 ms) into one request, then lists products, categories and brands', async () => {
    const suggest = jest.spyOn(catalogRepository, 'suggest');
    const { onOpenProduct, onApply } = renderSearch();
    type('ku');
    type('kur');
    type('kurta');
    expect(suggest).not.toHaveBeenCalled(); // still inside the debounce window
    const product = (await screen.findAllByTestId(/^search-suggest-product-/))[0]!;
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith('kurta');
    expect(product.props.accessibilityLabel).toMatch(/^Product: /);

    fireEvent.press(product);
    expect(onOpenProduct).toHaveBeenCalledWith(String(product.props.testID).slice(23));

    fireEvent.press(await screen.findByTestId('search-suggest-category-cat_kurtas'));
    expect(onApply).toHaveBeenCalledWith({ kind: 'category', categoryId: 'cat_kurtas' });
  });

  it('applies a brand suggestion as a brand filter', async () => {
    const { onApply } = renderSearch();
    type('Indigo');
    fireEvent.press(await screen.findByTestId('search-suggest-brand-sel_001'));
    expect(onApply).toHaveBeenCalledWith({ kind: 'brand', brandId: 'sel_001' });
  });

  it('submitting runs the search on the shop list and remembers it', async () => {
    const { onApply } = renderSearch();
    type('  jeans ');
    fireEvent(screen.getByTestId('search-input'), 'submitEditing');
    expect(onApply).toHaveBeenCalledWith({ kind: 'search', search: 'jeans' });
    expect(useRecentSearches.getState().searches).toEqual(['jeans']);
  });

  it('lists the last 10 recent searches; each can be searched again or removed, or all cleared', async () => {
    for (let i = 0; i < 12; i++) useRecentSearches.getState().add(`query ${i}`);
    const { onApply } = renderSearch();
    expect(screen.getAllByTestId(/^search-recent-\d+$/)).toHaveLength(10);
    expect(screen.getByText('query 11')).toBeOnTheScreen(); // newest first

    fireEvent.press(screen.getByTestId('search-recent-remove-0'));
    expect(screen.queryByText('query 11')).toBeNull();
    expect(screen.getByTestId('search-recent-remove-0').props.accessibilityLabel).toBe(
      'Remove query 10 from recent searches',
    );

    fireEvent.press(screen.getByTestId('search-recent-0'));
    expect(onApply).toHaveBeenCalledWith({ kind: 'search', search: 'query 10' });

    fireEvent.press(screen.getByTestId('search-recent-clear'));
    expect(screen.queryByTestId('search-recent')).toBeNull();
    expect(screen.getByTestId('search-hint')).toBeOnTheScreen();
  });

  it('says "did you mean" when nothing matches, and searches for it when tapped', async () => {
    const { onApply } = renderSearch();
    type('kurat');
    expect(await screen.findByTestId('search-no-suggestions')).toBeOnTheScreen();
    expect(screen.getByText('Did you mean kurta?')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('search-did-you-mean'));
    expect(onApply).toHaveBeenCalledWith({ kind: 'search', search: 'kurta' });
  });

  it('shows an error with retry when suggestions fail, and still lets you submit', async () => {
    const suggest = jest
      .spyOn(catalogRepository, 'suggest')
      .mockRejectedValueOnce(new Error('boom'));
    const { onApply } = renderSearch();
    type('kurta');
    expect(await screen.findByText('Try again')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('search-submit-row'));
    expect(onApply).toHaveBeenCalledWith({ kind: 'search', search: 'kurta' });
    suggest.mockRestore();
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() =>
      expect(screen.queryAllByTestId(/^search-suggest-product-/).length).toBeGreaterThan(0),
    );
  });

  it('exposes roles and names on every touchable (recent rows and suggestion rows)', async () => {
    useRecentSearches.getState().add('kurta');
    renderSearch();
    expect(a11yProblems(screen.root)).toEqual([]);
    type('kurta');
    await screen.findAllByTestId(/^search-suggest-product-/);
    expect(a11yProblems(screen.root)).toEqual([]);
  });
});
