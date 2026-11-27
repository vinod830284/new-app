import type { Money } from '@/shared/utils/money';

import type { Totals } from './pricing';

/** Domain model: the backend's cart/address/order responses (docs/api/orders.md). */
export interface CartLine {
  variantId: string;
  productId: string;
  title: string;
  sellerId: string;
  sellerName: string;
  size: string;
  colour: string;
  thumbnailUrl: string | null;
  unitPrice: Money;
  quantity: number;
  /** Units the seller has right now; the line can't be ordered when this is below `quantity`. */
  stock: number;
}

export interface Cart {
  lines: CartLine[];
  /** Server-computed over ALL lines (paise). Checkout re-validates stock and re-prices. */
  totals: Totals;
  currency: Money['currency'];
}

export interface AddressInput {
  fullName: string;
  /** E.164. */
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface Address extends AddressInput {
  id: string;
  isDefault: boolean;
}

export type OrderStatus = 'placed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cod';

export interface OrderItem {
  variantId: string;
  productId: string;
  title: string;
  sellerName: string;
  size: string;
  colour: string;
  unitPrice: Money;
  quantity: number;
  lineTotal: Money;
}

export interface Order {
  id: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  /** ISO-8601 UTC. */
  placedAt: string;
  items: OrderItem[];
  subtotal: Money;
  shipping: Money;
  total: Money;
  /** Snapshot taken when the order was placed. */
  shipTo: AddressInput;
}

export interface OrderSummary {
  id: string;
  status: OrderStatus;
  placedAt: string;
  total: Money;
  itemCount: number;
  firstItemTitle: string;
}
