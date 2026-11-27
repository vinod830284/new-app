import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';

import type { SqlDatabase } from '@/core/database/types';
import { DEFAULT_REMOTE_CONFIG } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { a11yProblems } from '@/test/a11y';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase, signInDemo } from '@/test/seededDatabase';

import { useSessionStore } from '../features/auth/model/sessionStore';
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

/** Audits what is on screen now (the focused screen; covered screens are hidden from screen readers). */
function auditVisible(): string[] {
  return a11yProblems(screen.root);
}

beforeEach(async () => {
  mockFetch([]);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  mockDb = await createSeededDatabase();
});

describe('accessibility: every tappable element has a role and a name', () => {
  it('sign-in', async () => {
    useSessionStore.setState({ status: 'unauthenticated', user: null, requestedRole: 'buyer' });
    render();
    await screen.findByTestId('login-send-code');
    expect(auditVisible()).toEqual([]);
  });

  it('buyer screens: shop, filters, product, bag, checkout, account', async () => {
    const { user } = await signInDemo(mockDb, 'buyer');
    useSessionStore.setState({ status: 'authenticated', user, requestedRole: 'buyer' });
    render();
    await screen.findAllByTestId(/^product-row-/);
    const problems: Record<string, string[]> = { shop: auditVisible() };

    fireEvent.press(screen.getByTestId('shop-filters-toggle'));
    await screen.findByTestId('filter-size');
    problems.filters = auditVisible();
    fireEvent.press(screen.getByTestId('shop-filters-apply'));

    const { rows } = await mockDb.execute(
      "SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.status = 'active' AND s.status = 'approved' LIMIT 1",
    );
    act(() => navigationRef.navigate('ProductDetail', { productId: String(rows[0]!.id) }));
    await screen.findByTestId('product-detail');
    problems.product = auditVisible();

    for (const tab of ['bag', 'wishlist', 'account'] as const) {
      act(() => navigationRef.navigate('App', { screen: tab }));
      await screen.findByTestId(`tab-${tab}`);
      problems[tab] = auditVisible();
    }
    act(() => navigationRef.navigate('Checkout'));
    await screen.findByTestId('checkout-screen');
    problems.checkout = auditVisible();
    act(() => navigationRef.navigate('AddressForm'));
    await screen.findByTestId('address-form');
    problems.addressForm = auditVisible();

    expect(problems).toEqual(Object.fromEntries(Object.keys(problems).map(k => [k, []])));
  });

  it('seller screens: dashboard, products, editor, orders', async () => {
    const { user } = await signInDemo(mockDb, 'seller');
    useSessionStore.setState({ status: 'authenticated', user, requestedRole: 'seller' });
    render();
    await screen.findByTestId('seller-dashboard');
    const problems: Record<string, string[]> = { dashboard: auditVisible() };
    fireEvent.press(screen.getByTestId('tab-sellerProducts'));
    await screen.findAllByTestId(/^seller-product-/);
    problems.products = auditVisible();
    act(() => navigationRef.navigate('ProductEditor'));
    await screen.findByTestId('product-editor');
    problems.editor = auditVisible();
    act(() => navigationRef.navigate('App', { screen: 'sellerOrders' }));
    await screen.findByTestId('seller-orders');
    problems.orders = auditVisible();
    expect(problems).toEqual(Object.fromEntries(Object.keys(problems).map(k => [k, []])));
  });
});
