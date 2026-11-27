import { z } from 'zod';

import type { HttpClient } from '@/core/network/httpClient';
import { currencyCodeSchema } from '@/shared/utils/money';

import type { CatalogRepository } from '../model/catalogRepository';
import type {
  CatalogFacets,
  Category,
  Page,
  Product,
  ProductSummary,
  SearchSuggestions,
} from '../model/types';

/** The public catalog from the API (docs/api/openapi.yaml → catalog). Same contract as the SQLite one. */
const money = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
});
const rating = z.object({
  average: z.number().min(0).max(5),
  count: z.number().int().nonnegative(),
});
const category: z.ZodType<Category> = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
});
const summary: z.ZodType<ProductSummary> = z.object({
  id: z.string(),
  title: z.string(),
  categoryId: z.string(),
  sellerId: z.string(),
  sellerName: z.string(),
  price: money,
  mrp: money,
  rating,
  thumbnailUrl: z.string().nullable(),
  inStock: z.boolean(),
});
const page: z.ZodType<Page<ProductSummary>> = z.object({
  items: z.array(summary),
  nextCursor: z.string().optional(),
});
const product: z.ZodType<Product> = z.object({
  id: z.string(),
  title: z.string(),
  categoryId: z.string(),
  sellerId: z.string(),
  sellerName: z.string(),
  price: money,
  mrp: money,
  rating,
  description: z.string(),
  imageUrls: z.array(z.string()),
  variants: z.array(
    z.object({
      id: z.string(),
      size: z.string(),
      colour: z.string(),
      sku: z.string(),
      price: money,
      stock: z.number().int(),
    }),
  ),
  createdAt: z.string(),
});
const facetValue = z.object({ value: z.string(), count: z.number().int().nonnegative() });
const facets: z.ZodType<CatalogFacets> = z.object({
  sizes: z.array(facetValue),
  colours: z.array(facetValue),
  brands: z.array(
    z.object({ id: z.string(), name: z.string(), count: z.number().int().nonnegative() }),
  ),
  priceRange: z.object({ minMinor: z.number(), maxMinor: z.number() }).nullable(),
  ratings: z.array(z.object({ minRating: z.number(), count: z.number().int().nonnegative() })),
  inStockCount: z.number().int().nonnegative(),
});
const namedRef = z.object({ id: z.string(), name: z.string() });
const suggestions: z.ZodType<SearchSuggestions> = z.object({
  products: z.array(
    z.object({ id: z.string(), title: z.string(), thumbnailUrl: z.string().nullable() }),
  ),
  categories: z.array(namedRef),
  brands: z.array(namedRef),
  didYouMean: z.string().optional(),
});

const csv = (values?: readonly string[]) => (values?.length ? values.join(',') : undefined);

export function createHttpCatalogRepository(api: HttpClient): CatalogRepository {
  return {
    listCategories: () =>
      api.request('/v1/categories', { schema: z.array(category), authenticated: false }),
    listProducts: query =>
      api.request('/v1/products', {
        authenticated: false,
        schema: page,
        query: {
          categoryId: query.categoryId,
          search: query.search?.trim() || undefined,
          sizes: csv(query.sizes),
          colours: csv(query.colours),
          brands: csv(query.brands),
          minPriceMinor: query.minPriceMinor,
          maxPriceMinor: query.maxPriceMinor,
          minRating: query.minRating,
          inStock: query.inStock ? true : undefined,
          sort: query.sort,
          limit: query.limit,
          cursor: query.cursor,
        },
      }),
    getSummaries: async ids =>
      ids.length
        ? api.request('/v1/products/summaries', {
            authenticated: false,
            schema: z.array(summary),
            query: { ids: [...new Set(ids)].slice(0, 100).join(',') },
          })
        : [],
    listFacets: (scope = {}) =>
      api.request('/v1/catalog/facets', {
        authenticated: false,
        schema: facets,
        query: { categoryId: scope.categoryId, search: scope.search?.trim() || undefined },
      }),
    suggest: query =>
      api.request('/v1/search/suggest', {
        authenticated: false,
        schema: suggestions,
        query: { q: query.trim().slice(0, 100) },
      }),
    getProduct: async id => {
      try {
        return await api.request(`/v1/products/${encodeURIComponent(id)}`, {
          authenticated: false,
          schema: product,
        });
      } catch (error) {
        // The contract: unknown or hidden product → null (screens show "not found").
        if ((error as { status?: number }).status === 404) return null;
        throw error;
      }
    },
  };
}
