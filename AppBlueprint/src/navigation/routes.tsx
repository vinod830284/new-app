import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback } from 'react';
import { z } from 'zod';

import { withScreenErrorBoundary } from '@/core/errors/ErrorBoundary';
import { LoginScreen } from '@/features/auth';
import { ProductDetailScreen, ProductListScreen } from '@/features/products';
import { SettingsScreen } from '@/features/settings';
import { EmptyState } from '@/shared/ui/EmptyState';

import type { ProductsStackParamList } from './types';

/**
 * Route adapters: the only place where features meet navigation. They translate
 * route params into validated props and navigation actions into callbacks, so
 * feature screens stay navigation-agnostic and trivially testable.
 *
 * Every route is wrapped in its own error boundary at module scope (never inside
 * render, which would remount the screen on every render).
 */
const productIdSchema = z.number().int().positive();

function ProductListRoute({
  navigation,
}: NativeStackScreenProps<ProductsStackParamList, 'ProductList'>) {
  const openProduct = useCallback(
    (id: number) => navigation.navigate('ProductDetail', { id }),
    [navigation],
  );
  return <ProductListScreen onOpenProduct={openProduct} />;
}

function ProductDetailRoute({
  route,
}: NativeStackScreenProps<ProductsStackParamList, 'ProductDetail'>) {
  const parsed = productIdSchema.safeParse(route.params.id);
  if (!parsed.success) {
    // Malformed deep link (e.g. appblueprint://products/abc)
    return (
      <EmptyState
        title="Link not recognised"
        message="This product link is invalid or has expired."
      />
    );
  }
  return <ProductDetailScreen productId={parsed.data} />;
}

export const Routes = {
  Login: withScreenErrorBoundary(LoginScreen, 'Login'),
  ProductList: withScreenErrorBoundary(ProductListRoute, 'ProductList'),
  ProductDetail: withScreenErrorBoundary(ProductDetailRoute, 'ProductDetail'),
  Settings: withScreenErrorBoundary(SettingsScreen, 'Settings'),
};
