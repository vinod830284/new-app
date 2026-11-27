import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';

import type { SqlDatabase } from '@/core/database/types';
import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase, signInDemo } from '@/test/seededDatabase';

import { useSessionStore } from '../features/auth/model/sessionStore';
import { createAddressRepository } from '../features/orders/data/addressRepository';
import { createCartRepository } from '../features/orders/data/cartRepository';
import { createOrderRepository } from '../features/orders/data/orderRepository';
import { navigationRef } from './navigationRef';
import { RootNavigator } from './RootNavigator';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

function render() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, {
    config: DEFAULT_REMOTE_CONFIG,
    source: 'default',
  });
  return renderWithProviders(<RootNavigator />, { queryClient });
}

beforeEach(async () => {
  mockFetch([]);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  mockDb = await createSeededDatabase();
});

describe('seller tools (navigator integration)', () => {
  beforeEach(async () => {
    const { user } = await signInDemo(mockDb, 'seller');
    useSessionStore.setState({ status: 'authenticated', user, requestedRole: 'seller' });
  });

  it('seller mode shows the configured seller tabs', async () => {
    render();
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map(tab => tab.props.testID)).toEqual([
      'tab-sellerDashboard',
      'tab-sellerProducts',
      'tab-sellerOrders',
      'tab-account',
    ]);
  });

  it('creates a product: validation → draft → photo → published, visible to buyers', async () => {
    render();
    fireEvent.press(await screen.findByTestId('tab-sellerProducts'));
    fireEvent.press(await screen.findByTestId('seller-products-add'));
    expect(await screen.findByTestId('product-editor')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('editor-save-draft'));
    expect(await screen.findByText('Use 3–120 characters.')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('editor-title'), 'Handloom Linen Kurta');
    fireEvent.changeText(screen.getByTestId('editor-price'), '2,499.50');
    fireEvent.press(screen.getByTestId('editor-colour-White'));
    fireEvent.press(screen.getByTestId('editor-size-M'));
    fireEvent.changeText(await screen.findByTestId('editor-stock-M-White'), '7');

    // Publishing without a photo is refused; a photo from the library fixes it.
    fireEvent.press(screen.getByTestId('editor-publish'));
    expect(await screen.findByText('Add at least one photo to publish.')).toBeOnTheScreen();
    jest.mocked(launchImageLibrary).mockResolvedValueOnce({
      assets: [{ base64: '/9j/4AAQSkZJRg', type: 'image/jpeg' }],
    });
    fireEvent.press(screen.getByTestId('editor-add-photo'));
    expect(await screen.findByTestId('editor-remove-photo-0')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('editor-publish'));

    expect(await screen.findByText('Handloom Linen Kurta')).toBeOnTheScreen(); // back on the list
    const { rows } = await mockDb.execute(
      "SELECT p.status, p.price_minor, v.stock, (SELECT count(*) FROM product_images i WHERE i.product_id = p.id) AS photos FROM products p JOIN product_variants v ON v.product_id = p.id WHERE p.title = 'Handloom Linen Kurta'",
    );
    expect(rows).toEqual([{ status: 'active', price_minor: 249_950, stock: 7, photos: 1 }]);
  });

  it('marks a received order as shipped; the order is updated for the buyer', async () => {
    // A buyer orders one of this seller's products.
    const { user: buyer } = await signInDemo(mockDb, 'buyer');
    const { rows } = await mockDb.execute(
      "SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.seller_id = 'sel_001' AND p.status = 'active' AND v.stock > 0 LIMIT 1",
    );
    await createCartRepository(async () => mockDb).addItem(buyer, String(rows[0]!.id));
    const address = await createAddressRepository(async () => mockDb).save(buyer, {
      fullName: 'Asha',
      phone: '+919000000001',
      line1: '1 Road',
      city: 'Pune',
      state: 'MH',
      pincode: '411001',
    });
    const order = await createOrderRepository(async () => mockDb).placeOrder(buyer, {
      addressId: address.id,
      idempotencyKey: 'seller-flow-1',
    });

    render();
    fireEvent.press(await screen.findByTestId('tab-sellerOrders'));
    fireEvent.press(await screen.findByTestId(`seller-order-${order.id}`));
    expect(await screen.findByTestId('seller-order-status')).toHaveTextContent('To ship');
    fireEvent.press(screen.getByTestId('seller-mark-shipped'));
    await waitFor(() =>
      expect(screen.getByTestId('seller-order-status')).toHaveTextContent('Shipped'),
    );
    const status = await mockDb.execute('SELECT status FROM orders WHERE id = ?', [order.id]);
    expect(status.rows[0]?.status).toBe('shipped');
  });
});

describe('buyers never reach seller tools', () => {
  it('has no seller tabs and the seller routes do not exist', async () => {
    const { user } = await signInDemo(mockDb, 'buyer');
    useSessionStore.setState({ status: 'authenticated', user, requestedRole: 'seller' });
    render();
    await screen.findByTestId('tab-shop');
    expect(screen.queryByTestId('tab-sellerProducts')).toBeNull();
    act(() => navigationRef.navigate('ProductEditor'));
    act(() => navigationRef.navigate('SellerOrderDetail', { orderId: 'ord_x' }));
    expect(screen.queryByTestId('product-editor')).toBeNull();
    expect(screen.queryByTestId('seller-order-detail')).toBeNull();
    expect(screen.getByTestId('tab-shop')).toBeOnTheScreen();
  });
});
