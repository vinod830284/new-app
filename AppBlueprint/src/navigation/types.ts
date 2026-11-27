import type { NavigatorScreenParams } from '@react-navigation/native';

/**
 * Single source of truth for every route and its params. Navigation calls are
 * type-checked against these lists (see the global declaration below).
 */
export type ProductsStackParamList = {
  ProductList: undefined;
  /** `id` arrives as a number for in-app navigation, and is re-validated for deep links. */
  ProductDetail: { id: number };
};

export type MainTabParamList = {
  ProductsTab: NavigatorScreenParams<ProductsStackParamList>;
  Settings: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Main: NavigatorScreenParams<MainTabParamList>;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
