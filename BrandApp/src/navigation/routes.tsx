import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, type ComponentType } from 'react';
import { z } from 'zod';

import { withScreenErrorBoundary } from '@/core/errors/ErrorBoundary';
import type { TabId } from '@/core/remoteConfig/remoteConfig.schema';
import { LoginScreen, useCurrentUser } from '@/features/auth';
import {
  ProductDetailScreen,
  requestShop,
  SearchScreen,
  ShopScreen,
  type ProductSummary,
} from '@/features/catalog';
import {
  AddressFormScreen,
  AddToBagBar,
  BagScreen,
  CheckoutScreen,
  OrderDetailScreen,
  OrderPlacedScreen,
  OrdersScreen,
} from '@/features/orders';
import {
  ProductEditorScreen,
  SellerDashboardScreen,
  SellerOrderDetailScreen,
  SellerOrdersScreen,
  SellerProductsScreen,
} from '@/features/seller';
import { SettingsScreen } from '@/features/settings';
import { SaveButton, WishlistScreen } from '@/features/wishlist';

import type { AppTabParamList, RootStackParamList } from './types';

/**
 * Note (React Navigation 7): `navigate` no longer goes BACK to a screen already in the stack; pushed
 * screens return to the tabs with `popTo('App', …)`.
 *
 * Route adapters: the only place where features meet navigation. They translate
 * route params into validated props and navigation actions into callbacks, so
 * feature screens stay navigation-agnostic and trivially testable.
 *
 * Every route is wrapped in its own error boundary at module scope (never inside
 * render, which would remount the screen on every render).
 */
type TabProps<T extends keyof AppTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<AppTabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

/** Product ids reach us from deep links and push payloads: allow only the id alphabet. */
const productIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
/** Never matches a product, so an invalid id shows "not found" without querying with junk. */
const INVALID_PRODUCT_ID = '-';

const renderSaveButton = (product: ProductSummary) => (
  <SaveButton productId={product.id} variant="overlay" />
);
const renderSaveButtonForId = (productId: string) => <SaveButton productId={productId} />;

/** Ids from links and push payloads: only the id alphabet, else a never-matching id ("not found"). */
const safeId = (value: unknown) => {
  const parsed = productIdSchema.safeParse(value);
  return parsed.success ? parsed.data : INVALID_PRODUCT_ID;
};

function ShopRoute({ navigation }: TabProps<'shop'>) {
  const open = useCallback(
    (productId: string) => navigation.navigate('ProductDetail', { productId }),
    [navigation],
  );
  const openSearch = useCallback(() => navigation.navigate('Search'), [navigation]);
  return (
    <ShopScreen
      onOpenProduct={open}
      onOpenSearch={openSearch}
      renderProductAccessory={renderSaveButton}
    />
  );
}

function SearchRoute({ navigation }: NativeStackScreenProps<RootStackParamList, 'Search'>) {
  return (
    <SearchScreen
      onBack={() =>
        navigation.canGoBack() ? navigation.goBack() : navigation.popTo('App', { screen: 'shop' })
      }
      onOpenProduct={productId => navigation.navigate('ProductDetail', { productId })}
      // The shop list shows the result: hand it over, then return to the tabs.
      onApply={intent => {
        requestShop(intent);
        navigation.popTo('App', { screen: 'shop' });
      }}
    />
  );
}

function WishlistRoute({ navigation }: TabProps<'wishlist'>) {
  const open = useCallback(
    (productId: string) => navigation.navigate('ProductDetail', { productId }),
    [navigation],
  );
  return <WishlistScreen onOpenProduct={open} />;
}

function ProductDetailRoute({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'ProductDetail'>) {
  const parsed = productIdSchema.safeParse(route.params?.productId);
  return (
    <ProductDetailScreen
      productId={parsed.success ? parsed.data : INVALID_PRODUCT_ID}
      renderAccessory={renderSaveButtonForId}
      renderPurchaseBar={variant => (
        <AddToBagBar
          variant={variant}
          onViewBag={() => navigation.popTo('App', { screen: 'bag' })}
        />
      )}
      onBack={() =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.navigate('App', { screen: 'shop' })
      }
    />
  );
}

function BagRoute({ navigation }: TabProps<'bag'>) {
  return (
    <BagScreen
      onCheckout={() => navigation.navigate('Checkout')}
      onOpenProduct={productId => navigation.navigate('ProductDetail', { productId })}
      onShop={() => navigation.navigate('shop')}
    />
  );
}

function AccountRoute({ navigation }: TabProps<'account'>) {
  return <SettingsScreen onOpenOrders={() => navigation.navigate('Orders')} />;
}

function CheckoutRoute({ navigation }: NativeStackScreenProps<RootStackParamList, 'Checkout'>) {
  return (
    <CheckoutScreen
      onBack={() => navigation.goBack()}
      onAddAddress={() => navigation.navigate('AddressForm')}
      onEditAddress={addressId => navigation.navigate('AddressForm', { addressId })}
      // Replace: back from the confirmation must not return to a checkout that already ran.
      onPlaced={orderId => navigation.replace('OrderPlaced', { orderId })}
      onStockProblem={() => navigation.popTo('App', { screen: 'bag' })}
    />
  );
}

function AddressFormRoute({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'AddressForm'>) {
  const user = useCurrentUser();
  const id = route.params?.addressId;
  return (
    <AddressFormScreen
      addressId={id === undefined ? undefined : safeId(id)}
      defaultPhone={user?.phone}
      onDone={() => navigation.goBack()}
    />
  );
}

function OrderPlacedRoute({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'OrderPlaced'>) {
  const orderId = safeId(route.params?.orderId);
  return (
    <OrderPlacedScreen
      orderId={orderId}
      onViewOrder={() => navigation.replace('OrderDetail', { orderId })}
      onContinue={() => navigation.popTo('App', { screen: 'shop' })}
    />
  );
}

function OrdersRoute({ navigation }: NativeStackScreenProps<RootStackParamList, 'Orders'>) {
  return (
    <OrdersScreen
      onBack={() =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.navigate('App', { screen: 'account' })
      }
      onOpenOrder={orderId => navigation.navigate('OrderDetail', { orderId })}
    />
  );
}

function OrderDetailRoute({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'OrderDetail'>) {
  return (
    <OrderDetailScreen
      orderId={safeId(route.params?.orderId)}
      onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Orders'))}
    />
  );
}

function SellerDashboardRoute({ navigation }: TabProps<'sellerDashboard'>) {
  return (
    <SellerDashboardScreen
      onAddProduct={() => navigation.navigate('ProductEditor')}
      onOpenOrders={() => navigation.navigate('sellerOrders')}
    />
  );
}

function SellerProductsRoute({ navigation }: TabProps<'sellerProducts'>) {
  return (
    <SellerProductsScreen
      onAdd={() => navigation.navigate('ProductEditor')}
      onEdit={productId => navigation.navigate('ProductEditor', { productId })}
    />
  );
}

function SellerOrdersRoute({ navigation }: TabProps<'sellerOrders'>) {
  return (
    <SellerOrdersScreen
      onOpenOrder={orderId => navigation.navigate('SellerOrderDetail', { orderId })}
    />
  );
}

function ProductEditorRoute({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'ProductEditor'>) {
  const id = route.params?.productId;
  return (
    <ProductEditorScreen
      productId={id === undefined ? undefined : safeId(id)}
      onDone={() =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.popTo('App', { screen: 'sellerProducts' })
      }
    />
  );
}

function SellerOrderDetailRoute({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'SellerOrderDetail'>) {
  return (
    <SellerOrderDetailScreen
      orderId={safeId(route.params?.orderId)}
      onBack={() =>
        navigation.canGoBack()
          ? navigation.goBack()
          : navigation.popTo('App', { screen: 'sellerOrders' })
      }
    />
  );
}

export const Routes = {
  Login: withScreenErrorBoundary(LoginScreen, 'Login'),
  ProductDetail: withScreenErrorBoundary(ProductDetailRoute, 'ProductDetail'),
  Search: withScreenErrorBoundary(SearchRoute, 'Search'),
  Checkout: withScreenErrorBoundary(CheckoutRoute, 'Checkout'),
  AddressForm: withScreenErrorBoundary(AddressFormRoute, 'AddressForm'),
  OrderPlaced: withScreenErrorBoundary(OrderPlacedRoute, 'OrderPlaced'),
  Orders: withScreenErrorBoundary(OrdersRoute, 'Orders'),
  OrderDetail: withScreenErrorBoundary(OrderDetailRoute, 'OrderDetail'),
  ProductEditor: withScreenErrorBoundary(ProductEditorRoute, 'ProductEditor'),
  SellerOrderDetail: withScreenErrorBoundary(SellerOrderDetailRoute, 'SellerOrderDetail'),
};

/** The fixed screen registry behind config-driven tabs (ids from TAB_IDS). */
export const TAB_SCREENS: Record<TabId, ComponentType<TabProps<TabId>>> = {
  shop: withScreenErrorBoundary(ShopRoute, 'Shop') as ComponentType<TabProps<TabId>>,
  wishlist: withScreenErrorBoundary(WishlistRoute, 'Wishlist') as ComponentType<TabProps<TabId>>,
  bag: withScreenErrorBoundary(BagRoute, 'Bag') as ComponentType<TabProps<TabId>>,
  account: withScreenErrorBoundary(AccountRoute, 'Account') as ComponentType<TabProps<TabId>>,
  sellerDashboard: withScreenErrorBoundary(
    SellerDashboardRoute,
    'SellerDashboard',
  ) as ComponentType<TabProps<TabId>>,
  sellerProducts: withScreenErrorBoundary(SellerProductsRoute, 'SellerProducts') as ComponentType<
    TabProps<TabId>
  >,
  sellerOrders: withScreenErrorBoundary(SellerOrdersRoute, 'SellerOrders') as ComponentType<
    TabProps<TabId>
  >,
};
