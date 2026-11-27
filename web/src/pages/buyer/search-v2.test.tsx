import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { EMPTY_FILTERS } from '../../lib/shopUrl';
import { FilterPanel } from './ShopPage';
import { SearchView } from './SearchView';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const wrap = (node: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  );

it('Escape first closes the suggestion list, then the search view', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ products: [{ id: 'p', title: 'Kurta', thumbnailUrl: null }], categories: [], brands: [] }))));
  const onClose = vi.fn();
  wrap(<SearchView initial="" onSearch={vi.fn()} onClose={onClose} />);
  const input = screen.getByRole('combobox');
  fireEvent.change(input, { target: { value: 'kur' } });
  await screen.findByRole('option');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(onClose).not.toHaveBeenCalled();
  expect(input.getAttribute('aria-expanded')).toBe('false');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

const facets = {
  sizes: [{ value: 'M', count: 1 }],
  colours: [],
  brands: [],
  priceRange: null,
  ratings: [{ minRating: 4, count: 5 }, { minRating: 3, count: 8 }],
  inStockCount: 6,
};

it('"Any rating" comes first and clears the minimum rating', () => {
  const onRating = vi.fn();
  render(<FilterPanel facets={facets} filters={{ ...EMPTY_FILTERS, minRating: 4 }} onToggle={vi.fn()} onRating={onRating} onInStock={vi.fn()} />);
  const group = screen.getByRole('radiogroup', { name: 'Customer rating' });
  const radios = group.querySelectorAll('[role=radio]');
  expect(radios[0]!.textContent).toBe('Any rating');
  expect(radios[1]!.textContent).toBe('4★ & above (5)');
  fireEvent.click(radios[0]!);
  expect(onRating).toHaveBeenCalledWith(undefined);
  fireEvent.click(radios[2]!);
  expect(onRating).toHaveBeenLastCalledWith(3);
});

it('chips have spoken counts and in-stock is a switch', () => {
  const onInStock = vi.fn();
  render(<FilterPanel facets={facets} filters={EMPTY_FILTERS} onToggle={vi.fn()} onRating={vi.fn()} onInStock={onInStock} />);
  expect(screen.getByRole('button', { name: 'M, 1 product' })).toBeTruthy();
  const sw = screen.getByRole('switch', { name: 'In stock only (6)' });
  expect(sw.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(sw);
  expect(onInStock).toHaveBeenCalled();
});
