import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { SqlDatabase } from '@/core/database/types';
import { DEFAULT_REMOTE_CONFIG, type RemoteConfig } from '@/core/remoteConfig/remoteConfig.schema';
import { remoteConfigQueryKey } from '@/core/remoteConfig/useRemoteConfig';
import { mockFetch } from '@/test/mockFetch';
import { createTestQueryClient, renderWithProviders } from '@/test/renderWithProviders';
import { createSeededDatabase } from '@/test/seededDatabase';

// Session state is driven through the store, exactly as authService does at runtime.
import { useSessionStore } from '../features/auth/model/sessionStore';
import { permissionsFor } from '../features/auth/model/permissions';
import type { User } from '../features/auth/model/types';
import { navigationRef } from './navigationRef';
import { RootNavigator } from './RootNavigator';

let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

const userFor = (id: string, name: string, seller: User['seller']): User => ({
  id,
  phone: '+919000000009',
  displayName: name,
  seller,
  permissions: permissionsFor(seller),
});
const buyer = userFor('usr_demo_buyer', 'Asha', null);
const seller = userFor('usr_demo_seller', 'Ravi', {
  id: 'sel_001',
  storeName: 'Indigo Threads',
  status: 'approved',
});
const pending = userFor('usr_demo_pending', 'Meera', {
  id: 'sel_005',
  storeName: 'Pending Looms',
  status: 'pending',
});

function renderNavigator(config: RemoteConfig = DEFAULT_REMOTE_CONFIG) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(remoteConfigQueryKey, { config, source: 'default' });
  return renderWithProviders(<RootNavigator />, { queryClient });
}

describe('RootNavigator (auth + role gating)', () => {
  beforeAll(async () => {
    mockDb = await createSeededDatabase();
  });
  beforeEach(() => {
    mockFetch([]);
  });

  it('shows a loading state while the session is being restored, and nothing while sealed', () => {
    useSessionStore.setState({ status: 'restoring', user: null });
    renderNavigator();
    expect(screen.getByText('Restoring your session…')).toBeOnTheScreen();
  });

  it('renders no screens at all while the session is sealed behind app lock', () => {
    useSessionStore.setState({ status: 'locked', user: null });
    const { toJSON } = renderNavigator();
    expect(toJSON()).toBeNull();
  });

  it('only exposes sign-in and sign-up to signed-out users', async () => {
    useSessionStore.setState({ status: 'unauthenticated', user: null, requestedRole: 'buyer' });
    renderNavigator();
    expect(await screen.findByTestId('login-send-code')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-shop')).toBeNull();
  });

  it('a buyer gets the shopping tabs and NEVER the seller dashboard, even when requesting seller mode', async () => {
    useSessionStore.setState({ status: 'authenticated', user: buyer, requestedRole: 'seller' });
    renderNavigator();
    expect(await screen.findByTestId('tab-shop')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-sellerDashboard')).toBeNull();
  });

  it('a pending seller is still a buyer', async () => {
    useSessionStore.setState({ status: 'authenticated', user: pending, requestedRole: 'seller' });
    renderNavigator();
    expect(await screen.findByTestId('tab-shop')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-sellerDashboard')).toBeNull();
  });

  it('navigating to the seller dashboard (e.g. from a parsed deep link) does nothing for a buyer', async () => {
    useSessionStore.setState({ status: 'authenticated', user: buyer, requestedRole: 'buyer' });
    renderNavigator();
    await screen.findByTestId('tab-shop');
    act(() => {
      // The route does not exist in the buyer's navigator, so this action is unhandled.
      navigationRef.navigate('App', { screen: 'sellerDashboard' });
    });
    expect(screen.queryByTestId('seller-dashboard')).toBeNull();
    expect(screen.getByTestId('tab-shop')).toBeOnTheScreen();
  });

  it('an approved seller in seller mode gets the seller tabs with their own dashboard', async () => {
    useSessionStore.setState({ status: 'authenticated', user: seller, requestedRole: 'seller' });
    renderNavigator();
    expect(await screen.findByTestId('tab-sellerDashboard')).toBeOnTheScreen();
    expect(await screen.findByText('Indigo Threads')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-shop')).toBeNull();
  });

  it('builds tabs from the app config: order, labels and permission filtering', async () => {
    useSessionStore.setState({ status: 'authenticated', user: buyer, requestedRole: 'buyer' });
    renderNavigator({
      ...DEFAULT_REMOTE_CONFIG,
      navigation: {
        ...DEFAULT_REMOTE_CONFIG.navigation,
        buyerTabs: [
          { id: 'wishlist', labelKey: 'tabs.wishlist', icon: 'heart', permission: 'wishlist:use' },
          { id: 'shop', labelKey: 'tabs.shop', icon: 'home' },
          // A buyer lacks this permission: the tab must not exist.
          {
            id: 'sellerDashboard',
            labelKey: 'tabs.seller',
            icon: 'grid',
            permission: 'seller:dashboard',
          },
        ],
      },
    });
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map(tab => tab.props.testID)).toEqual(['tab-wishlist', 'tab-shop', 'tab-account']);
  });

  it('hides a tab when the user API does not grant its permission', async () => {
    useSessionStore.setState({
      status: 'authenticated',
      user: { ...buyer, permissions: [] },
      requestedRole: 'buyer',
    });
    renderNavigator();
    expect(await screen.findByTestId('tab-shop')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-wishlist')).toBeNull();
  });

  it('switching mode from the shared Account tab lands on the first tab of the new mode', async () => {
    useSessionStore.setState({ status: 'authenticated', user: seller, requestedRole: 'buyer' });
    renderNavigator();
    fireEvent.press(await screen.findByTestId('tab-account'));
    act(() => useSessionStore.setState({ requestedRole: 'seller' }));
    expect(await screen.findByTestId('seller-dashboard')).toBeOnTheScreen();
  });

  it('switches between modes when the role changes, and back to sign-in on sign-out', async () => {
    useSessionStore.setState({ status: 'authenticated', user: seller, requestedRole: 'buyer' });
    renderNavigator();
    await screen.findByTestId('tab-shop');
    act(() => useSessionStore.setState({ requestedRole: 'seller' }));
    expect(await screen.findByTestId('tab-sellerDashboard')).toBeOnTheScreen();
    act(() => useSessionStore.setState({ status: 'unauthenticated', user: null }));
    expect(await screen.findByTestId('login-send-code')).toBeOnTheScreen();
  });
});

describe('RootNavigator (buyer shopping)', () => {
  let productId: string;
  let productTitle: string;

  beforeAll(async () => {
    mockDb = await createSeededDatabase();
    const { rows } = await mockDb.execute(
      `SELECT p.id, p.title FROM products p JOIN sellers s ON s.id = p.seller_id
        WHERE p.status = 'active' AND s.status = 'approved' ORDER BY p.created_at DESC, p.id DESC LIMIT 1`,
    );
    productId = String(rows[0]?.id);
    productTitle = String(rows[0]?.title);
  });
  beforeEach(() => {
    mockFetch([]);
    useSessionStore.setState({ status: 'authenticated', user: buyer, requestedRole: 'buyer' });
  });

  it('lists products, opens one, and saves it to the wishlist', async () => {
    renderNavigator();
    fireEvent.press(await screen.findByTestId(`product-row-${productId}`));
    expect(await screen.findByTestId('product-detail')).toBeOnTheScreen();
    expect(screen.getAllByText(productTitle).length).toBeGreaterThan(0);

    fireEvent.press(screen.getByTestId(`save-${productId}`));
    await waitFor(() => expect(screen.getByLabelText('Remove from wishlist')).toBeOnTheScreen());
  });

  it('treats a malformed product id (e.g. from a link) as not found', async () => {
    renderNavigator();
    await screen.findByTestId('tab-shop');
    act(() => navigationRef.navigate('ProductDetail', { productId: "x' OR '1'='1" }));
    expect(await screen.findByText('Product not available')).toBeOnTheScreen();
  });
});
