import type { Money } from '@/shared/utils/money';

/** Domain model — independent of storage (SQLite now, NestJS API later). */
export interface Category {
  id: string;
  slug: string;
  name: string;
}

export interface ProductSummary {
  id: string;
  title: string;
  categoryId: string;
  sellerId: string;
  sellerName: string;
  price: Money;
  /** Maximum retail price (≥ price). Discount % = derived (`discountPercent`). */
  mrp: Money;
  /** Average 0–5 (one decimal) and number of ratings; count 0 = not rated yet. */
  rating: { average: number; count: number };
  thumbnailUrl: string | null;
  inStock: boolean;
}

export interface ProductVariant {
  id: string;
  size: string;
  colour: string;
  sku: string;
  price: Money;
  stock: number;
}

export interface Product extends Omit<ProductSummary, 'thumbnailUrl' | 'inStock'> {
  description: string;
  imageUrls: string[];
  variants: ProductVariant[];
  /** ISO-8601 UTC */
  createdAt: string;
}

/** `relevance` only makes sense with a search text (the API answers 400 otherwise). */
export type ProductSort =
  | 'relevance'
  | 'popular'
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'discount';

export interface ProductFilters {
  categoryId?: string;
  search?: string;
  /** Matches products with an IN-STOCK variant in one of these sizes (and colours, if given). */
  sizes?: string[];
  colours?: string[];
  /** Brand = seller id. */
  brands?: string[];
  minPriceMinor?: number;
  maxPriceMinor?: number;
  /** Only products rated at least this (e.g. 4 = "4★ & above"). */
  minRating?: number;
  /** true = only products with at least one variant in stock. */
  inStock?: boolean;
  sort?: ProductSort;
}

export interface ProductQuery extends ProductFilters {
  limit: number;
  /** Opaque keyset cursor from the previous page. */
  cursor?: string;
}

/** A filter value with the number of products it would leave (counted per product). */
export interface FacetValue {
  value: string;
  count: number;
}

export interface CatalogFacets {
  sizes: FacetValue[];
  colours: FacetValue[];
  brands: { id: string; name: string; count: number }[];
  priceRange: { minMinor: number; maxMinor: number } | null;
  /** "4★ & above" style options: products rated at least `minRating`. */
  ratings: { minRating: number; count: number }[];
  inStockCount: number;
}

/** What the facets are counted within (other filters are ignored so counts stay stable). */
export interface FacetScope {
  categoryId?: string;
  search?: string;
}

export interface NamedRef {
  id: string;
  name: string;
}

export interface SearchSuggestions {
  products: { id: string; title: string; thumbnailUrl: string | null }[];
  categories: NamedRef[];
  /** Brand id = seller id. */
  brands: NamedRef[];
  /** Closest known words when the query itself matches nothing ("kurat" → "kurta"). */
  didYouMean?: string;
}

export interface Page<T> {
  items: T[];
  nextCursor?: string;
}
