import type { NavigatorScreenParams } from '@react-navigation/native';

import type { TabId } from '@/core/remoteConfig/remoteConfig.schema';

/**
 * Single source of truth for every route and its params. Navigation calls are
 * type-checked against these lists (see the global declaration below).
 *
 * Tabs are DYNAMIC (app-config `navigation`, filtered by the user's permissions), but their names
 * come from the fixed TAB_IDS list: the server can choose and order known screens, never add routes.
 */
export type AppTabParamList = Record<TabId, undefined>;

export type RootStackParamList = {
  Login: undefined;
  App: NavigatorScreenParams<AppTabParamList>;
  /** `productId` comes from links too: validated in the route adapter. */
  ProductDetail: { productId: string };
  Search: undefined;
  Checkout: undefined;
  AddressForm: { addressId?: string } | undefined;
  OrderPlaced: { orderId: string };
  Orders: undefined;
  /** `orderId` comes from links too: validated; someone else's order is simply not found. */
  OrderDetail: { orderId: string };
  /** Seller-only (registered only for users with seller:manage-products). */
  ProductEditor: { productId?: string } | undefined;
  SellerOrderDetail: { orderId: string };
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
