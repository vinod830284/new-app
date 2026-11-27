import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { api } from './api';
import * as s from './schemas';
import { readViewed, addViewed, syncViewed } from './recent';
import type { ShopFilters } from './shopUrl';
import { useSession } from '../auth/session';

export type { ShopFilters };

const PAGE = 24;

// ---- catalog (public data, signed-in UI) ----
export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => api('/v1/categories', { schema: z.array(s.category) }), staleTime: 5 * 60_000 });

export const useFacets = (categoryId?: string, search?: string) =>
  useQuery({
    queryKey: ['facets', categoryId ?? 'all', search ?? ''],
    queryFn: () => api('/v1/catalog/facets', { query: { categoryId, search }, schema: s.facets }),
  });

/** Type-ahead (products, categories, brands, "did you mean"). Needs 2+ characters. */
export const useSuggest = (q: string, enabled = true) =>
  useQuery({
    queryKey: ['suggest', q],
    enabled: enabled && q.length >= 2,
    staleTime: 60_000,
    queryFn: () => api('/v1/search/suggest', { query: { q }, auth: false, schema: s.searchSuggestions }),
  });

export const useProducts = (filters: ShopFilters) =>
  useInfiniteQuery({
    queryKey: ['products', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api('/v1/products', {
        query: {
          categoryId: filters.categoryId,
          search: filters.search,
          sizes: filters.sizes,
          colours: filters.colours,
          brands: filters.brands,
          // relevance only exists while searching (the API answers 400 otherwise)
          sort: filters.sort === 'relevance' && !filters.search ? 'newest' : filters.sort,
          minPriceMinor: filters.minPriceMinor,
          maxPriceMinor: filters.maxPriceMinor,
          minRating: filters.minRating,
          inStock: filters.inStock ? 'true' : undefined,
          limit: PAGE,
          cursor: pageParam,
        },
        schema: s.productPage,
      }),
    getNextPageParam: last => last.nextCursor,
  });

export const useProduct = (id: string) =>
  useQuery({ queryKey: ['product', id], queryFn: () => api(`/v1/products/${encodeURIComponent(id)}`, { schema: s.product }) });

export const useProductSummaries = (ids: string[] | undefined) =>
  useQuery({
    queryKey: ['summaries', ids],
    enabled: !!ids?.length,
    queryFn: () => api('/v1/products/summaries', { query: { ids }, schema: z.array(s.productSummary) }),
  });

// ---- recently viewed (device list, synced with the account) ----
const VIEWED = ['recently-viewed'];
export const useRecentlyViewedIds = () => {
  const { status } = useSession();
  return useQuery({
    queryKey: VIEWED,
    enabled: status === 'signed_in',
    staleTime: Infinity,
    queryFn: () =>
      syncViewed(
        ids => api('/v1/me/recently-viewed', { method: 'POST', body: { productIds: ids } }),
        () => api('/v1/me/recently-viewed', { schema: z.array(z.string()) }),
      ),
    placeholderData: () => readViewed(),
  });
};

/** Call when a product page is opened: device first, then the server (best effort). */
export function useRecordView() {
  const qc = useQueryClient();
  return (productId: string) => {
    qc.setQueryData(VIEWED, addViewed(productId));
    void api('/v1/me/recently-viewed', { method: 'POST', body: { productIds: [productId] } }).catch(() => undefined);
  };
}

// ---- wishlist ----
export const useWishlistIds = () =>
  useQuery({ queryKey: ['wishlist'], queryFn: () => api('/v1/wishlist', { schema: z.array(z.string()) }) });

export const useWishlistProducts = (ids: string[] | undefined) =>
  useQuery({
    queryKey: ['wishlist-products', ids],
    enabled: !!ids,
    queryFn: () =>
      ids!.length
        ? api('/v1/products/summaries', { query: { ids }, schema: z.array(s.productSummary) })
        : Promise.resolve([]),
  });

/** Optimistic heart toggle, rolled back on failure (like the app). */
export function useToggleWishlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, save }: { productId: string; save: boolean }) =>
      api(`/v1/wishlist/${encodeURIComponent(productId)}`, { method: save ? 'PUT' : 'DELETE' }),
    onMutate: async ({ productId, save }) => {
      await qc.cancelQueries({ queryKey: ['wishlist'] });
      const before = qc.getQueryData<string[]>(['wishlist']);
      qc.setQueryData<string[]>(['wishlist'], ids =>
        save ? [productId, ...(ids ?? []).filter(id => id !== productId)] : (ids ?? []).filter(id => id !== productId),
      );
      return { before };
    },
    onError: (_e, _v, context) => qc.setQueryData(['wishlist'], context?.before),
    onSettled: () => qc.invalidateQueries({ queryKey: ['wishlist'] }),
  });
}

// ---- cart / addresses / orders ----
export const useCart = () => useQuery({ queryKey: ['cart'], queryFn: () => api('/v1/cart', { schema: s.cart }) });

export function useCartMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { variantId: string; quantity: number; mode: 'add' | 'set' }) =>
      input.mode === 'add'
        ? api('/v1/cart/items', { method: 'POST', body: { variantId: input.variantId, quantity: input.quantity }, schema: s.cart })
        : api(`/v1/cart/items/${encodeURIComponent(input.variantId)}`, {
            method: 'PUT',
            body: { quantity: input.quantity },
            schema: s.cart,
          }),
    onSuccess: cart => qc.setQueryData(['cart'], cart),
  });
}

export const useAddresses = () =>
  useQuery({ queryKey: ['addresses'], queryFn: () => api('/v1/addresses', { schema: z.array(s.address) }) });

export function useSaveAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ input, id }: { input: s.AddressInput; id?: string }) =>
      api(id ? `/v1/addresses/${id}` : '/v1/addresses', { method: id ? 'PUT' : 'POST', body: input, schema: s.address }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['addresses'] }),
  });
}

export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { addressId: string; expectedTotalMinor: number; idempotencyKey: string }) =>
      api('/v1/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': input.idempotencyKey },
        body: { addressId: input.addressId, expectedTotalMinor: input.expectedTotalMinor },
        schema: s.order,
      }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['cart'] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export const useOrders = () =>
  useQuery({ queryKey: ['orders'], queryFn: () => api('/v1/orders', { schema: z.array(s.orderSummary) }) });
export const useOrder = (id: string) =>
  useQuery({ queryKey: ['orders', id], queryFn: () => api(`/v1/orders/${encodeURIComponent(id)}`, { schema: s.order }) });

// ---- seller ----
export const useSellerDashboard = () =>
  useQuery({ queryKey: ['seller', 'dashboard'], queryFn: () => api('/v1/seller/dashboard', { schema: s.sellerDashboard }) });
export const useSellerProducts = (status?: s.ProductStatus) =>
  useQuery({
    queryKey: ['seller', 'products', status ?? 'all'],
    queryFn: () => api('/v1/seller/products', { query: { status }, schema: z.array(s.sellerProductSummary) }),
  });
export const useSellerProduct = (id: string | undefined) =>
  useQuery({
    queryKey: ['seller', 'product', id],
    enabled: !!id,
    queryFn: () => api(`/v1/seller/products/${encodeURIComponent(id!)}`, { schema: s.sellerProduct }),
  });

export interface ProductWrite {
  title: string;
  description: string;
  categoryId: string;
  priceMinor: number;
  variants: { size: string; colour: string; stock: number }[];
  images: string[];
  status: s.ProductStatus;
  expectedStock?: Record<string, number>;
}

export function useSaveProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: ProductWrite }) =>
      api(id ? `/v1/seller/products/${encodeURIComponent(id)}` : '/v1/seller/products', {
        method: id ? 'PUT' : 'POST',
        body,
        schema: s.sellerProduct,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['seller'] }),
  });
}

export const useReceivedOrders = () =>
  useQuery({ queryKey: ['seller', 'orders'], queryFn: () => api('/v1/seller/orders', { schema: z.array(s.receivedOrder) }) });
export const useReceivedOrder = (id: string) =>
  useQuery({
    queryKey: ['seller', 'orders', id],
    queryFn: () => api(`/v1/seller/orders/${encodeURIComponent(id)}`, { schema: s.receivedOrder }),
  });
export function useShipOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/v1/seller/orders/${encodeURIComponent(id)}/ship`, { method: 'POST', schema: s.receivedOrder }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['seller'] }),
  });
}
