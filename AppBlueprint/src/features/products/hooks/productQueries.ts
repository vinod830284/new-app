import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { productsApi } from '../api/productsApi';
import type { ProductSummary } from '../model/types';

/** Query-key factory: one place defines cache identity, so invalidation is precise. */
export const productKeys = {
  all: ['products'] as const,
  list: (search: string) => [...productKeys.all, 'list', { search }] as const,
  detail: (id: number) => [...productKeys.all, 'detail', id] as const,
};

export function useProductList(search: string) {
  return useInfiniteQuery({
    queryKey: productKeys.list(search),
    queryFn: ({ pageParam, signal }) =>
      productsApi.list({ offset: pageParam, search: search || undefined, signal }),
    initialPageParam: 0,
    getNextPageParam: lastPage => lastPage.nextOffset,
    // Keep showing current results while a new search loads (no spinner flash per keystroke).
    placeholderData: keepPreviousData,
    // Derived data is computed by the cache (memoised per data change), not stored in state.
    select: (data): ProductSummary[] => data.pages.flatMap(page => page.items),
  });
}

export function useProduct(id: number) {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: ({ signal }) => productsApi.getById(id, signal),
  });
}
