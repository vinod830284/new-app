export interface ProductSummary {
  id: number;
  title: string;
  price: number;
  rating: number;
  category: string;
  thumbnailUrl: string;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  brand?: string;
  stock: number;
  imageUrl: string;
}

export interface ProductPage {
  items: ProductSummary[];
  total: number;
  /** Offset to request the next page from, or undefined when there are no more pages. */
  nextOffset?: number;
}
