import { z } from 'zod';

import type { HttpClient } from '@/core/network/httpClient';

import type { RecentlyViewedRepository } from '../model/recentlyViewedRepository';

/** docs/api/openapi.yaml → /v1/me/recently-viewed (signed-in users only; the user comes from the token). */
export function createHttpRecentlyViewedRepository(api: HttpClient): RecentlyViewedRepository {
  return {
    list: () => api.request('/v1/me/recently-viewed', { schema: z.array(z.string()).max(20) }),
    record: async productIds => {
      const ids = [...new Set(productIds)].slice(0, 20);
      if (ids.length === 0) return;
      await api.request('/v1/me/recently-viewed', {
        method: 'POST',
        body: { productIds: ids },
        schema: z.unknown(),
      });
    },
  };
}
