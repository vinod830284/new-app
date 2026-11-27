import { z } from 'zod';

import type { HttpClient } from '@/core/network/httpClient';

import type { WishlistRepository } from '../model/wishlistRepository';

/** docs/api/openapi.yaml → wishlist. Add/remove are idempotent on the server. */
export function createHttpWishlistRepository(api: HttpClient): WishlistRepository {
  return {
    listProductIds: () => api.request('/v1/wishlist', { schema: z.array(z.string()) }),
    add: async productId => {
      await api.request(`/v1/wishlist/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        schema: z.unknown(),
      });
    },
    remove: async productId => {
      await api.request(`/v1/wishlist/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        schema: z.unknown(),
      });
    },
  };
}
