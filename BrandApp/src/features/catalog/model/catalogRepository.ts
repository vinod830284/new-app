import type {
  CatalogFacets,
  Category,
  FacetScope,
  Page,
  Product,
  ProductQuery,
  ProductSummary,
  SearchSuggestions,
} from './types';

/**
 * Catalog data access contract. Today: encrypted SQLite. Later: NestJS API.
 * Both implementations must apply the same visibility rule: buyers only see
 * ACTIVE products from APPROVED sellers.
 */
export interface CatalogRepository {
  listCategories(): Promise<Category[]>;
  listProducts(query: ProductQuery): Promise<Page<ProductSummary>>;
  /** Visible products by id, in the given order; hidden or unknown ids are left out. */
  getSummaries(ids: readonly string[]): Promise<ProductSummary[]>;
  /** Counted filter values of visible products within a category and/or search (other filters ignored). */
  listFacets(scope?: FacetScope): Promise<CatalogFacets>;
  /** Type-ahead: up to 5 products, 3 categories, 3 brands; `didYouMean` when nothing matches (typo tolerant). */
  suggest(query: string): Promise<SearchSuggestions>;
  /** Returns null when the product doesn't exist or isn't visible to buyers. */
  getProduct(id: string): Promise<Product | null>;
}
