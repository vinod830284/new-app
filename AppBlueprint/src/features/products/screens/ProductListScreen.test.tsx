import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';

import { ProductListScreen } from './ProductListScreen';

function product(id: number) {
  return {
    id,
    title: `Product ${id}`,
    price: 9.99,
    rating: 4.5,
    category: 'beauty',
    thumbnail: `https://cdn.test/${id}.png`,
  };
}

function renderScreen(onOpenProduct = jest.fn()) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: DEFAULT_REMOTE_CONFIG,
    source: 'default',
  });
  renderWithProviders(<ProductListScreen onOpenProduct={onOpenProduct} />, { queryClient });
  return { onOpenProduct };
}

describe('ProductListScreen', () => {
  it('renders products and opens the selected one', async () => {
    mockFetch([
      {
        url: '/products',
        body: { products: [product(1), product(2)], total: 2, skip: 0, limit: 20 },
      },
    ]);
    const { onOpenProduct } = renderScreen();

    expect(screen.getByTestId('loading-state')).toBeOnTheScreen();
    fireEvent.press(await screen.findByTestId('product-row-2'));

    expect(onOpenProduct).toHaveBeenCalledWith(2);
  });

  it('shows an empty state when there are no products', async () => {
    mockFetch([{ url: '/products', body: { products: [], total: 0, skip: 0, limit: 20 } }]);
    renderScreen();
    expect(await screen.findByTestId('empty-state')).toBeOnTheScreen();
  });

  it('shows a user-friendly error and recovers on retry', async () => {
    const fetchMock = mockFetch([
      {
        url: '/products',
        respond: ({ callIndex }) =>
          callIndex === 0
            ? { status: 500 }
            : { status: 200, body: { products: [product(1)], total: 1, skip: 0, limit: 20 } },
      },
    ]);
    renderScreen();

    expect(
      await screen.findByText('Our servers are having trouble. Please try again shortly.'),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('retry-button'));

    expect(await screen.findByTestId('product-row-1')).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('hides search unless the remote feature flag enables it', async () => {
    mockFetch([
      { url: '/products', body: { products: [product(1)], total: 1, skip: 0, limit: 20 } },
    ]);
    renderScreen();
    await screen.findByTestId('product-row-1');
    expect(screen.queryByTestId('product-search')).toBeNull();
  });
});
