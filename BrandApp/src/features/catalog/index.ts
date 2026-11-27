/** Public API of the catalog feature. */
export { ShopScreen } from './screens/ShopScreen';
export { SearchScreen } from './screens/SearchScreen';
export { requestShop } from './model/shopIntentStore';
export { ProductDetailScreen } from './screens/ProductDetailScreen';
export { ProductRow } from './components/ProductRow';
export { ProductCard } from './components/ProductCard';
export {
  useCategories,
  useProductList,
  useProduct,
  useProductSummaries,
  useCatalogFacets,
  catalogKeys,
} from './hooks/catalogQueries';
export { seedCatalog } from './data';
export type { CatalogRepository } from './model/catalogRepository';
export type {
  Category,
  Product,
  ProductFilters,
  ProductSort,
  ProductSummary,
  ProductVariant,
} from './model/types';
export type { ShopIntent } from './model/shopFilters';
