import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { SqlDatabase } from '@/core/database/types';
import { renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase } from '@/test/seededDatabase';

import { useSessionStore } from '../../auth/model/sessionStore';
import type { User } from '../../auth/model/types';
import { wishlistRepository } from '../data';
import { WishlistScreen } from './WishlistScreen';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

const buyer: User = {
  id: 'usr_demo_buyer',
  phone: '+919000000001',
  displayName: 'Asha',
  permissions: ['wishlist:use', 'seller:apply'],
  seller: null,
};
let productId: string;

beforeEach(async () => {
  mockDb = await createSeededDatabase();
  useSessionStore.setState({ status: 'authenticated', user: buyer, requestedRole: 'buyer' });
  const products = await mockDb.execute(
    "SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.status = 'active' AND s.status = 'approved' LIMIT 1",
  );
  productId = String(products.rows[0]?.id);
});

describe('WishlistScreen', () => {
  it('shows an empty state, then saved products; removing one empties it again', async () => {
    await wishlistRepository.add(productId);
    const onOpen = jest.fn();
    renderWithProviders(<WishlistScreen onOpenProduct={onOpen} />);

    fireEvent.press(await screen.findByTestId(`product-row-${productId}`));
    expect(onOpen).toHaveBeenCalledWith(productId);

    fireEvent.press(screen.getByTestId(`save-${productId}`));
    expect(await screen.findByText('Your wishlist is empty')).toBeOnTheScreen();
    await expect(wishlistRepository.listProductIds()).resolves.toEqual([]);
  });

  it('rolls the heart back when saving fails', async () => {
    await wishlistRepository.add(productId);
    renderWithProviders(<WishlistScreen onOpenProduct={jest.fn()} />);
    await screen.findByTestId(`product-row-${productId}`);

    const remove = jest
      .spyOn(wishlistRepository, 'remove')
      .mockRejectedValueOnce(new Error('disk full'));
    fireEvent.press(screen.getByTestId(`save-${productId}`));
    await waitFor(() => expect(remove).toHaveBeenCalled());
    expect(await screen.findByLabelText('Remove from wishlist')).toBeOnTheScreen();
    remove.mockRestore();
  });
});
