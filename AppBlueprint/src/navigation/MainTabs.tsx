import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { Routes } from './routes';
import type { MainTabParamList, ProductsStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const ProductsStack = createNativeStackNavigator<ProductsStackParamList>();

function ProductsNavigator() {
  return (
    <ProductsStack.Navigator>
      <ProductsStack.Screen
        name="ProductList"
        component={Routes.ProductList}
        options={{ title: 'Products' }}
      />
      <ProductsStack.Screen
        name="ProductDetail"
        component={Routes.ProductDetail}
        options={{ title: 'Product' }}
      />
    </ProductsStack.Navigator>
  );
}

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ tabBarIconStyle: { display: 'none' }, tabBarLabelPosition: 'beside-icon' }}
    >
      <Tab.Screen
        name="ProductsTab"
        component={ProductsNavigator}
        options={{ title: 'Products', headerShown: false, tabBarButtonTestID: 'tab-products' }}
      />
      <Tab.Screen
        name="Settings"
        component={Routes.Settings}
        options={{ tabBarButtonTestID: 'tab-settings' }}
      />
    </Tab.Navigator>
  );
}
