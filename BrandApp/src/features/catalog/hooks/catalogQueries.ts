import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { catalogRepository } from '../data';
import type { FacetScope, ProductFilters, ProductSummary } from '../model/types';

const DEFAULT_PAGE_SIZE = 20;

/** Query-key factory: the single definition of catalog cache identity. */
export const catalogKeys = {
  all: ['catalog'] as const,
  categories: () => [...catalogKeys.all, 'categories'] as const,
  products: (filters: ProductFilters) => [...catalogKeys.all, 'products', filters] as const,
  facets: (scope: FacetScope) => [...catalogKeys.all, 'facets', scope] as const,
  suggest: (query: string) => [...catalogKeys.all, 'suggest', query] as const,
  summaries: (ids: readonly string[]) => [...catalogKeys.all, 'summaries', ids] as const,
  product: (id: string) => [...catalogKeys.all, 'product', id] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: catalogKeys.categories(),
    queryFn: () => catalogRepository.listCategories(),
    staleTime: Infinity, // local seed data; invalidated explicitly when it changes
  });
}

/** `pageSize` comes from the app config (`listing.pageSize`). */
export function useProductList(filters: ProductFilters, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...catalogKeys.products(filters), pageSize],
    queryFn: ({ pageParam }) =>
      catalogRepository.listProducts({ ...filters, limit: pageSize, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: lastPage => lastPage.nextCursor,
    placeholderData: keepPreviousData,
    select: (data): ProductSummary[] => data.pages.flatMap(page => page.items),
  });
}

/** Counted filter options (sizes, colours, brands, ratings, in stock) for the category and/or search. */
export function useCatalogFacets(categoryId: string | undefined, search?: string) {
  const text = search?.trim() || undefined;
  const scope: FacetScope = {
    ...(categoryId ? { categoryId } : {}),
    ...(text ? { search: text } : {}),
  };
  return useQuery({
    queryKey: catalogKeys.facets(scope),
    queryFn: () => catalogRepository.listFacets(scope),
  });
}

export const MIN_SUGGEST_LENGTH = 2;

/** Type-ahead suggestions; callers pass the already-debounced text. Off below 2 characters. */
export function useSearchSuggestions(query: string) {
  const text = query.trim();
  return useQuery({
    queryKey: catalogKeys.suggest(text),
    queryFn: () => catalogRepository.suggest(text),
    enabled: text.length >= MIN_SUGGEST_LENGTH,
    staleTime: 60_000,
  });
}

/** Visible products for a list of ids (e.g. the wishlist), in that order. */
export function useProductSummaries(ids: readonly string[] | undefined) {
  return useQuery({
    queryKey: catalogKeys.summaries(ids ?? []),
    queryFn: () => catalogRepository.getSummaries(ids ?? []),
    enabled: ids !== undefined,
    placeholderData: keepPreviousData,
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: catalogKeys.product(id),
    queryFn: () => catalogRepository.getProduct(id),
  });
}
