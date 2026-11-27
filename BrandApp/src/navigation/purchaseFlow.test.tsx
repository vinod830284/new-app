import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';

import type { SqlDatabase } from '@/core/database/types';
import { DEFAULT_REMOTE_CONFIG, type RemoteConfig } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { useSecurityStore } from '@/core/security/securityStore';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase, signInDemo } from '@/test/seededDatabase';

import { useSessionStore } from '../features/auth/model/sessionStore';
import { navigationRef } from './navigationRef';
import { RootNavigator } from './RootNavigator';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

let variant: { id: string; productId: string; size: string; price: number };

function render(config: RemoteConfig = DEFAULT_REMOTE_CONFIG) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, { config, source: 'default' });
  return renderWithProviders(<RootNavigator />, { queryClient });
}

async function openProductAndAddToBag() {
  await screen.findByTestId('tab-shop');
  act(() => navigationRef.navigate('ProductDetail', { productId: variant.productId }));
  await screen.findByTestId('product-detail');
  // Single colour or first colour is preselected; pick the in-stock size.
  fireEvent.press(await screen.findByTestId(`product-size-${variant.size}`));
  fireEvent.press(screen.getByTestId('product-add-to-bag'));
  expect(await screen.findByTestId('added-to-bag')).toBeOnTheScreen();
}

beforeEach(async () => {
  mockFetch([]);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  mockDb = await createSeededDatabase();
  const { user } = await signInDemo(mockDb, 'buyer');
  useSessionStore.setState({ status: 'authenticated', user, requestedRole: 'buyer' });
  useSecurityStore.getState().reset();
  // The first colour's first in-stock size of a visible product (what the screen preselects).
  const { rows } = await mockDb.execute(
    `SELECT v.id, v.product_id, v.size, coalesce(v.price_minor, p.price_minor) AS price
       FROM product_variants v JOIN products p ON p.id = v.product_id
       JOIN sellers s ON s.id = p.seller_id
      WHERE p.status = 'active' AND s.status = 'approved' AND v.stock >= 2
        AND v.colour = (SELECT colour FROM product_variants WHERE product_id = p.id ORDER BY rowid LIMIT 1)
      ORDER BY p.id LIMIT 1`,
  );
  variant = {
    id: String(rows[0]!.id),
    productId: String(rows[0]!.product_id),
    size: String(rows[0]!.size),
    price: Number(rows[0]!.price),
  };
});

describe('purchase flow (navigator integration)', () => {
  it('product → bag → checkout → new address → place order → confirmation → order detail', async () => {
    useSecurityStore.getState().markChecksFinished();
    render();
    await openProductAndAddToBag();
    fireEvent.press(screen.getByTestId('product-view-bag'));
    expect(await screen.findByTestId(`bag-line-${variant.id}`)).toBeOnTheScreen();
    expect(screen.getByTestId('tab-bag-badge')).toHaveTextContent('1');
    fireEvent.press(screen.getByTestId(`bag-qty-${variant.id}-plus`));
    await waitFor(() =>
      expect(screen.getByTestId(`bag-qty-${variant.id}-value`)).toHaveTextContent('2'),
    );

    fireEvent.press(screen.getByTestId('bag-checkout'));
    expect(await screen.findByTestId('checkout-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('checkout-place-order')).toBeDisabled(); // no address yet

    fireEvent.press(screen.getByTestId('checkout-add-address'));
    fireEvent.changeText(await screen.findByTestId('address-fullName'), 'Asha Buyer');
    fireEvent.changeText(screen.getByTestId('address-line1'), '12 MG Road');
    fireEvent.changeText(screen.getByTestId('address-city'), 'Bengaluru');
    fireEvent.changeText(screen.getByTestId('address-state'), 'Karnataka');
    fireEvent.changeText(screen.getByTestId('address-pincode'), '56000'); // one digit short
    fireEvent.press(screen.getByTestId('address-save'));
    expect(await screen.findByText('Enter a valid 6-digit PIN code')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('address-pincode'), '560001');
    fireEvent.press(screen.getByTestId('address-save'));

    await waitFor(() => expect(screen.getByTestId('checkout-place-order')).toBeEnabled());
    fireEvent.press(screen.getByTestId('checkout-place-order'));
    expect(await screen.findByTestId('order-placed')).toBeOnTheScreen();

    const { rows } = await mockDb.execute('SELECT total_minor, subtotal_minor FROM orders');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.subtotal_minor).toBe(variant.price * 2);

    fireEvent.press(screen.getByTestId('order-placed-view'));
    expect(await screen.findByTestId('order-detail')).toBeOnTheScreen();
    expect(screen.getByText('Asha Buyer')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-bag-badge', { includeHiddenElements: true })).toBeNull(); // bag emptied
  });

  it('waits for the device-integrity checks before allowing an order (R5)', async () => {
    render();
    await openProductAndAddToBag();
    await mockDb.execute(
      "INSERT INTO addresses (id, user_id, full_name, phone, line1, city, state, pincode, is_default, created_at) VALUES ('adr_1', 'usr_demo_buyer', 'Asha', '+919000000001', '1 Road', 'Pune', 'MH', '411001', 1, '2026-01-01')",
    );
    act(() => navigationRef.navigate('Checkout'));
    expect(await screen.findByTestId('checkout-verifying')).toBeOnTheScreen();
    expect(screen.getByTestId('checkout-place-order')).toBeDisabled();
    act(() => useSecurityStore.getState().markChecksFinished());
    await waitFor(() => expect(screen.getByTestId('checkout-place-order')).toBeEnabled());
  });

  it('the checkout kill switch disables ordering without a release', async () => {
    useSecurityStore.getState().markChecksFinished();
    render({ ...DEFAULT_REMOTE_CONFIG, killSwitches: { checkout: true, sellerOnboarding: false } });
    await openProductAndAddToBag();
    act(() => navigationRef.navigate('Checkout'));
    expect(await screen.findByTestId('checkout-killed')).toBeOnTheScreen();
    expect(screen.getByTestId('checkout-place-order')).toBeDisabled();
  });

  it('an order link with a malformed or foreign id shows "not found"', async () => {
    render();
    await screen.findByTestId('tab-shop');
    act(() => navigationRef.navigate('OrderDetail', { orderId: "ord_x' OR 1=1" }));
    expect(await screen.findByText('Order not found')).toBeOnTheScreen();
  });
});
