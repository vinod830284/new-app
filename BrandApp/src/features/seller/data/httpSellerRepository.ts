import { z } from 'zod';

import { isAppError } from '@/core/errors/AppError';
import type { HttpClient } from '@/core/network/httpClient';
import { AuthError } from '@/features/auth';
import { currencyCodeSchema } from '@/shared/utils/money';

import { SellerError } from '../model/errors';
import { validateProduct, type ProductStatus } from '../model/productForm';
import type { SellerRepository } from '../model/sellerRepository';
import type {
  ReceivedOrder,
  SellerDashboard,
  SellerProduct,
  SellerProductSummary,
} from '../model/types';

/**
 * docs/api/openapi.yaml → seller. The seller is the token's user on the server. Form rules run here
 * first (same field errors as local data), the server re-validates everything.
 */
const SELLER_CODES = ['not_found', 'invalid', 'not_shippable', 'stock_changed'] as const;

async function call<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isAppError(error) && error.serverCode === 'not_allowed') throw new AuthError('not_allowed');
    if (
      isAppError(error) &&
      error.serverCode &&
      (SELLER_CODES as readonly string[]).includes(error.serverCode)
    ) {
      throw new SellerError(error.serverCode as (typeof SELLER_CODES)[number]);
    }
    throw error;
  }
}

const money = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
});
const productStatus = z.enum(['draft', 'active', 'archived']);
const dashboard: z.ZodType<SellerDashboard> = z.object({
  storeName: z.string(),
  products: z.object({ active: z.number(), draft: z.number(), archived: z.number() }),
  unitsInStock: z.number(),
  openOrders: z.number(),
  revenue: money,
});
const summary: z.ZodType<SellerProductSummary> = z.object({
  id: z.string(),
  title: z.string(),
  status: productStatus,
  price: money,
  thumbnailUrl: z.string().nullable(),
  variantCount: z.number(),
  unitsInStock: z.number(),
});
const product: z.ZodType<SellerProduct> = z.object({
  id: z.string(),
  status: productStatus,
  title: z.string(),
  description: z.string(),
  categoryId: z.string(),
  price: money,
  variants: z.array(
    z.object({ id: z.string(), size: z.string(), colour: z.string(), stock: z.number().int() }),
  ),
  images: z.array(z.string()),
});
const received: z.ZodType<ReceivedOrder> = z.object({
  id: z.string(),
  placedAt: z.string(),
  status: z.enum(['placed', 'shipped', 'delivered', 'cancelled']),
  items: z.array(
    z.object({
      variantId: z.string(),
      title: z.string(),
      size: z.string(),
      colour: z.string(),
      quantity: z.number().int(),
      lineTotal: money,
      fulfilment: z.enum(['pending', 'shipped', 'cancelled']),
    }),
  ),
  total: money,
  shipTo: z.object({
    fullName: z.string(),
    phone: z.string(),
    line1: z.string(),
    line2: z.string().optional(),
    city: z.string(),
    state: z.string(),
    pincode: z.string(),
  }),
});
const enc = encodeURIComponent;
const empty = z.unknown();

async function orNull<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof SellerError && error.code === 'not_found') return null;
    throw error;
  }
}

export function createHttpSellerRepository(api: HttpClient): SellerRepository {
  return {
    getDashboard: () => call(api.request('/v1/seller/dashboard', { schema: dashboard })),
    listProducts: (status?: ProductStatus) =>
      call(api.request('/v1/seller/products', { query: { status }, schema: z.array(summary) })),
    getProduct: id =>
      orNull(call(api.request(`/v1/seller/products/${enc(id)}`, { schema: product }))),
    saveProduct: (draft, status, id, loadedStock) => {
      // Categories are checked by the server; locally only the field rules matter.
      const result = validateProduct(draft, status, [draft.categoryId]);
      if (!result.ok) return Promise.reject(new SellerError('invalid', result.errors));
      return call(
        api.request(id ? `/v1/seller/products/${enc(id)}` : '/v1/seller/products', {
          method: id ? 'PUT' : 'POST',
          body: { ...result.input, status, ...(loadedStock ? { expectedStock: loadedStock } : {}) },
          schema: product,
        }),
      );
    },
    setStatus: (id, status) =>
      call(
        api.request(`/v1/seller/products/${enc(id)}/status`, {
          method: 'POST',
          body: { status },
          schema: product,
        }),
      ),
    setStock: async (variantId, stock) => {
      await call(
        api.request(`/v1/seller/variants/${enc(variantId)}/stock`, {
          method: 'PUT',
          body: { stock },
          schema: empty,
        }),
      );
    },
    listReceivedOrders: () => call(api.request('/v1/seller/orders', { schema: z.array(received) })),
    getReceivedOrder: orderId =>
      orNull(call(api.request(`/v1/seller/orders/${enc(orderId)}`, { schema: received }))),
    markShipped: orderId =>
      call(
        api.request(`/v1/seller/orders/${enc(orderId)}/ship`, { method: 'POST', schema: received }),
      ),
  };
}
