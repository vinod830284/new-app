import { screen } from '@testing-library/react-native';
import React from 'react';

import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';

import { ProductDetailScreen } from './ProductDetailScreen';

const detail = {
  id: 5,
  title: 'Red Lipstick',
  price: 12.5,
  rating: 4.2,
  category: 'beauty',
  thumbnail: 'https://cdn.test/5.png',
  description: 'A bold red.',
  stock: 3,
  images: ['https://cdn.test/5-large.png'],
};

function renderDetail(killSwitchOn: boolean) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: { ...DEFAULT_REMOTE_CONFIG, killSwitches: { productDetail: killSwitchOn } },
    source: 'network',
  });
  return renderWithProviders(<ProductDetailScreen productId={5} />, { queryClient });
}

describe('ProductDetailScreen', () => {
  it('renders the product', async () => {
    mockFetch([{ url: '/products/5', body: detail }]);
    renderDetail(false);
    expect(await screen.findByText('Red Lipstick')).toBeOnTheScreen();
    expect(screen.getByText('$12.50')).toBeOnTheScreen();
  });

  it('honours the remote kill switch without calling the API', () => {
    const fetchMock = mockFetch([{ url: '/products/5', body: detail }]);
    renderDetail(true);
    expect(screen.getByText('Temporarily unavailable')).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a not-found message for missing products', async () => {
    mockFetch([{ url: '/products/5', status: 404, body: {} }]);
    renderDetail(false);
    expect(
      await screen.findByText('We could not find what you were looking for.'),
    ).toBeOnTheScreen();
  });
});
