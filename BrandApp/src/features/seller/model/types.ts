import type { Money } from '@/shared/utils/money';

import type { ProductStatus, VariantInput } from './productForm';

/** Seller-side domain model (the backend's seller API shapes). */
export interface SellerDashboard {
  storeName: string;
  products: { active: number; draft: number; archived: number };
  unitsInStock: number;
  /** Orders with at least one of this seller's lines still to ship. */
  openOrders: number;
  /** This seller's share of all non-cancelled orders (paise). */
  revenue: Money;
}

export interface SellerProductSummary {
  id: string;
  title: string;
  status: ProductStatus;
  price: Money;
  thumbnailUrl: string | null;
  variantCount: number;
  unitsInStock: number;
}

export interface SellerProduct {
  id: string;
  status: ProductStatus;
  title: string;
  description: string;
  categoryId: string;
  price: Money;
  variants: (VariantInput & { id: string })[];
  images: string[];
}

export type FulfilmentStatus = 'pending' | 'shipped' | 'cancelled';

export interface ReceivedOrder {
  id: string;
  placedAt: string;
  status: 'placed' | 'shipped' | 'delivered' | 'cancelled';
  /** This seller's lines only. */
  items: {
    variantId: string;
    title: string;
    size: string;
    colour: string;
    quantity: number;
    lineTotal: Money;
    fulfilment: FulfilmentStatus;
  }[];
  /** This seller's share (paise). */
  total: Money;
  shipTo: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
}
