import { z } from 'zod';

import { isAppError } from '@/core/errors/AppError';
import type { HttpClient } from '@/core/network/httpClient';
import { currencyCodeSchema } from '@/shared/utils/money';

import { OrderError, type OrderErrorCode } from '../model/errors';
import type { AddressRepository, CartRepository, OrderRepository } from '../model/repositories';
import type { Address, Cart, Order, OrderSummary } from '../model/types';

/** docs/api/openapi.yaml → cart, addresses, orders. Same contracts as the local repositories. */
const ORDER_CODES: readonly OrderErrorCode[] = [
  'cart_empty',
  'cart_full',
  'out_of_stock',
  'quantity_invalid',
  'product_unavailable',
  'address_required',
  'address_invalid',
  'address_limit',
  'checkout_unavailable',
  'price_changed',
];

async function call<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (
      isAppError(error) &&
      error.serverCode &&
      (ORDER_CODES as readonly string[]).includes(error.serverCode)
    ) {
      throw new OrderError(error.serverCode as OrderErrorCode, error.variantIds ?? []);
    }
    throw error;
  }
}

const money = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
});
const totals = z.object({
  itemCount: z.number().int(),
  subtotalMinor: z.number().int(),
  shippingMinor: z.number().int(),
  totalMinor: z.number().int(),
  freeShippingRemainingMinor: z.number().int(),
});
const cart: z.ZodType<Cart> = z.object({
  lines: z.array(
    z.object({
      variantId: z.string(),
      productId: z.string(),
      title: z.string(),
      sellerId: z.string(),
      sellerName: z.string(),
      size: z.string(),
      colour: z.string(),
      thumbnailUrl: z.string().nullable(),
      unitPrice: money,
      quantity: z.number().int(),
      stock: z.number().int(),
    }),
  ),
  totals,
  currency: currencyCodeSchema,
});
const addressInput = z.object({
  fullName: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().optional(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
});
const address: z.ZodType<Address> = addressInput.extend({ id: z.string(), isDefault: z.boolean() });
const status = z.enum(['placed', 'shipped', 'delivered', 'cancelled']);
const order: z.ZodType<Order> = z.object({
  id: z.string(),
  status,
  paymentMethod: z.literal('cod'),
  placedAt: z.string(),
  items: z.array(
    z.object({
      variantId: z.string(),
      productId: z.string(),
      title: z.string(),
      sellerName: z.string(),
      size: z.string(),
      colour: z.string(),
      unitPrice: money,
      quantity: z.number().int(),
      lineTotal: money,
    }),
  ),
  subtotal: money,
  shipping: money,
  total: money,
  shipTo: addressInput,
});
const orderSummary: z.ZodType<OrderSummary> = z.object({
  id: z.string(),
  status,
  placedAt: z.string(),
  total: money,
  itemCount: z.number().int(),
  firstItemTitle: z.string(),
});
const empty = z.unknown();
const enc = encodeURIComponent;

export function createHttpCartRepository(api: HttpClient): CartRepository {
  return {
    getCart: () => call(api.request('/v1/cart', { schema: cart })),
    addItem: (variantId, quantity = 1) =>
      call(
        api.request('/v1/cart/items', {
          method: 'POST',
          body: { variantId, quantity },
          schema: cart,
        }),
      ),
    setQuantity: (variantId, quantity) =>
      call(
        api.request(`/v1/cart/items/${enc(variantId)}`, {
          method: 'PUT',
          body: { quantity },
          schema: cart,
        }),
      ),
  };
}

export function createHttpAddressRepository(api: HttpClient): AddressRepository {
  return {
    list: () => call(api.request('/v1/addresses', { schema: z.array(address) })),
    save: (input, id) =>
      call(
        api.request(id ? `/v1/addresses/${enc(id)}` : '/v1/addresses', {
          method: id ? 'PUT' : 'POST',
          body: input,
          schema: address,
        }),
      ),
    setDefault: async id => {
      await call(
        api.request(`/v1/addresses/${enc(id)}/default`, { method: 'POST', schema: empty }),
      );
    },
    remove: async id => {
      await call(api.request(`/v1/addresses/${enc(id)}`, { method: 'DELETE', schema: empty }));
    },
  };
}

export function createHttpOrderRepository(api: HttpClient): OrderRepository {
  return {
    placeOrder: ({ addressId, idempotencyKey, expectedTotalMinor }) =>
      call(
        api.request('/v1/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: { addressId, expectedTotalMinor },
          schema: order,
        }),
      ),
    listOrders: () => call(api.request('/v1/orders', { schema: z.array(orderSummary) })),
    getOrder: async id => {
      try {
        return await call(api.request(`/v1/orders/${enc(id)}`, { schema: order }));
      } catch (error) {
        if (isAppError(error) && error.status === 404) return null;
        throw error;
      }
    },
  };
}
