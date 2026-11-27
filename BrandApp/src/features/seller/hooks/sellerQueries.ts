import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { analytics } from '@/core/analytics/analytics';
import { can, useCurrentUser } from '@/features/auth';
import { catalogKeys } from '@/features/catalog';
import { orderKeys } from '@/features/orders';

import { sellerRepository } from '../data';
import type { ProductDraft, ProductStatus } from '../model/productForm';

/** Cache identity per USER (a seller account never sees another account's cached data). */
export const sellerKeys = {
  all: ['seller'] as const,
  dashboard: (userId: string | undefined) => [...sellerKeys.all, userId, 'dashboard'] as const,
  products: (userId: string | undefined) => [...sellerKeys.all, userId, 'products'] as const,
  product: (userId: string | undefined, id: string) =>
    [...sellerKeys.all, userId, 'product', id] as const,
  orders: (userId: string | undefined) => [...sellerKeys.all, userId, 'orders'] as const,
  order: (userId: string | undefined, id: string) =>
    [...sellerKeys.all, userId, 'order', id] as const,
};

export function useSellerDashboard() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: sellerKeys.dashboard(user?.id),
    queryFn: () => sellerRepository.getDashboard(),
    enabled: can(user, 'seller:dashboard'),
  });
}

export function useSellerProducts(status?: ProductStatus) {
  const user = useCurrentUser();
  return useQuery({
    queryKey: [...sellerKeys.products(user?.id), status ?? 'all'],
    queryFn: () => sellerRepository.listProducts(status),
    enabled: can(user, 'seller:manage-products'),
  });
}

export function useSellerProduct(id: string | undefined) {
  const user = useCurrentUser();
  return useQuery({
    queryKey: sellerKeys.product(user?.id, id ?? 'new'),
    queryFn: () => sellerRepository.getProduct(id!),
    enabled: id !== undefined && can(user, 'seller:manage-products'),
  });
}

/** After any product change: the seller's lists AND the buyer-facing catalog must refresh. */
function useInvalidateProducts() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [...sellerKeys.all, user?.id] }),
      queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
    ]);
}

export function useSaveProduct() {
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationKey: ['seller', 'save-product'],
    mutationFn: ({
      draft,
      status,
      id,
      loadedStock,
    }: {
      draft: ProductDraft;
      status: ProductStatus;
      id?: string;
      loadedStock?: Record<string, number>;
    }) => sellerRepository.saveProduct(draft, status, id, loadedStock),
    onSuccess: (_product, { status, id }) =>
      analytics.track('seller_product_saved', { status, is_new: id === undefined }),
    onSettled: invalidate,
  });
}

export function useSetProductStatus() {
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationKey: ['seller', 'set-status'],
    mutationFn: ({ id, status }: { id: string; status: ProductStatus }) =>
      sellerRepository.setStatus(id, status),
    onSettled: invalidate,
  });
}

export function useReceivedOrders() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: sellerKeys.orders(user?.id),
    queryFn: () => sellerRepository.listReceivedOrders(),
    enabled: can(user, 'seller:manage-products'),
  });
}

export function useReceivedOrder(id: string) {
  const user = useCurrentUser();
  return useQuery({
    queryKey: sellerKeys.order(user?.id, id),
    queryFn: () => sellerRepository.getReceivedOrder(id),
    enabled: can(user, 'seller:manage-products'),
  });
}

export function useMarkShipped() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['seller', 'mark-shipped'],
    mutationFn: (orderId: string) => sellerRepository.markShipped(orderId),
    onSuccess: () => analytics.track('seller_order_shipped', {}),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [...sellerKeys.all, user?.id] }),
        // The buyer's order status may change too (same device in this local phase).
        queryClient.invalidateQueries({ queryKey: orderKeys.all }),
      ]),
  });
}
