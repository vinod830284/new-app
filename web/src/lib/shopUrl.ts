import type { ProductSort } from './schemas';

/** Shop filters live in the query string so results are shareable and survive back/forward. */
export interface ShopFilters {
  categoryId?: string;
  search?: string;
  sizes: string[];
  colours: string[];
  brands: string[];
  sort: ProductSort;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  minRating?: number;
  inStock?: boolean;
}

export const EMPTY_FILTERS: ShopFilters = { sizes: [], colours: [], brands: [], sort: 'newest' };
const SORTS: ProductSort[] = ['relevance', 'popular', 'newest', 'price_asc', 'price_desc', 'discount'];

/** Relevance only exists while searching, and is the default then. */
export const defaultSort = (search?: string): ProductSort => (search ? 'relevance' : 'newest');

const list = (value: string | null) => (value ? value.split(',').filter(Boolean) : []);
const int = (value: string | null) => {
  const n = value === null ? NaN : Number(value);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
};

export function filtersFromParams(params: URLSearchParams): ShopFilters {
  const search = params.get('q')?.trim().slice(0, 100) || undefined;
  const raw = params.get('sort') as ProductSort | null;
  const sort = raw && SORTS.includes(raw) && (raw !== 'relevance' || search) ? raw : defaultSort(search);
  const rating = Number(params.get('rating'));
  return {
    categoryId: params.get('cat') || undefined,
    search,
    sizes: list(params.get('size')),
    colours: list(params.get('colour')),
    brands: list(params.get('brand')),
    sort,
    minPriceMinor: int(params.get('min')),
    maxPriceMinor: int(params.get('max')),
    minRating: rating >= 1 && rating <= 5 ? rating : undefined,
    inStock: params.get('stock') === '1' || undefined,
  };
}

/** Only non-default values are written, so the plain shop URL stays `/`. */
export function paramsFromFilters(f: ShopFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.search) p.set('q', f.search);
  if (f.categoryId) p.set('cat', f.categoryId);
  if (f.sizes.length) p.set('size', f.sizes.join(','));
  if (f.colours.length) p.set('colour', f.colours.join(','));
  if (f.brands.length) p.set('brand', f.brands.join(','));
  if (f.sort !== defaultSort(f.search)) p.set('sort', f.sort);
  if (f.minPriceMinor !== undefined) p.set('min', String(f.minPriceMinor));
  if (f.maxPriceMinor !== undefined) p.set('max', String(f.maxPriceMinor));
  if (f.minRating !== undefined) p.set('rating', String(f.minRating));
  if (f.inStock) p.set('stock', '1');
  return p;
}
