import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { analytics } from '@/core/analytics/analytics';
import { newId } from '@/core/crypto/ids';
import { toAppError } from '@/core/errors/AppError';
import { can, useCurrentUser } from '@/features/auth';
import { catalogKeys } from '@/features/catalog';

import { addressRepository, cartRepository, orderRepository } from '../data';
import { isOrderError } from '../model/errors';
import type { AddressInput, Cart } from '../model/types';

/** Cache identity per USER: accounts never share cart, address or order data. */
export const orderKeys = {
  all: ['orders'] as const,
  cart: (userId: string | undefined) => [...orderKeys.all, userId, 'cart'] as const,
  addresses: (userId: string | undefined) => [...orderKeys.all, userId, 'addresses'] as const,
  orders: (userId: string | undefined) => [...orderKeys.all, userId, 'list'] as const,
  order: (userId: string | undefined, id: string) =>
    [...orderKeys.all, userId, 'order', id] as const,
};

const reason = (error: unknown) => (isOrderError(error) ? error.code : toAppError(error).kind);

export function useCart() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: orderKeys.cart(user?.id),
    queryFn: () => cartRepository.getCart(),
    enabled: can(user, 'cart:use'),
  });
}

/** Items in the bag (tab badge). */
export function useCartCount(): number {
  return useCart().data?.totals.itemCount ?? 0;
}

function useCartMutation<V>(
  run: (variables: V) => Promise<Cart>,
  key: string,
  onDone?: () => void,
) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['orders', key],
    mutationFn: run,
    onSuccess: cart => {
      queryClient.setQueryData(orderKeys.cart(user?.id), cart);
      onDone?.();
    },
  });
}

export function useAddToCart() {
  return useCartMutation(
    ({ variantId, quantity = 1 }: { variantId: string; quantity?: number }) =>
      cartRepository.addItem(variantId, quantity),
    'add-to-cart',
    () => analytics.track('cart_item_added', {}),
  );
}

export function useSetCartQuantity() {
  return useCartMutation(
    ({ variantId, quantity }: { variantId: string; quantity: number }) =>
      cartRepository.setQuantity(variantId, quantity),
    'set-quantity',
  );
}

export function useAddresses() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: orderKeys.addresses(user?.id),
    queryFn: () => addressRepository.list(),
    enabled: can(user, 'orders:view'),
  });
}

export function useSaveAddress() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['orders', 'save-address'],
    mutationFn: ({ input, id }: { input: AddressInput; id?: string }) =>
      addressRepository.save(input, id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: orderKeys.addresses(user?.id) }),
  });
}

export function useDeleteAddress() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['orders', 'delete-address'],
    mutationFn: (id: string) => addressRepository.remove(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: orderKeys.addresses(user?.id) }),
  });
}

/**
 * Places the bag as an order. One idempotency key per checkout visit: a retry or double tap returns
 * the SAME order instead of a second one.
 */
export function usePlaceOrder() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [idempotencyKey] = useState(() => newId('chk'));
  return useMutation({
    mutationKey: ['orders', 'place-order'],
    mutationFn: ({
      addressId,
      expectedTotalMinor,
    }: {
      addressId: string;
      expectedTotalMinor: number;
    }) => orderRepository.placeOrder({ addressId, idempotencyKey, expectedTotalMinor }),
    onSuccess: order => {
      analytics.track('order_placed', {
        item_count: order.items.reduce((n, item) => n + item.quantity, 0),
      });
      queryClient.setQueryData(orderKeys.order(user?.id, order.id), order);
    },
    onError: error => analytics.track('order_failed', { reason: reason(error) }),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: orderKeys.cart(user?.id) }),
        queryClient.invalidateQueries({ queryKey: orderKeys.orders(user?.id) }),
        // Stock changed: product pages and lists must not show stale availability.
        queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
      ]);
    },
  });
}

export function useOrders() {
  const user = useCurrentUser();
  return useQuery({
    queryKey: orderKeys.orders(user?.id),
    queryFn: () => orderRepository.listOrders(),
    enabled: can(user, 'orders:view'),
  });
}

export function useOrder(orderId: string) {
  const user = useCurrentUser();
  return useQuery({
    queryKey: orderKeys.order(user?.id, orderId),
    queryFn: () => orderRepository.getOrder(orderId),
    enabled: can(user, 'orders:view'),
  });
}
