/** Same rules as the app (src/features/orders/model/pricing.ts). Integer paise only. */
export const CURRENCY = 'INR';
export const FREE_SHIPPING_THRESHOLD_MINOR = 99_900;
export const SHIPPING_FEE_MINOR = 9_900;
export const MAX_QUANTITY = 10;
export const MAX_CART_LINES = 50;

export interface Money {
  amountMinor: number;
  currency: string;
}

export const money = (amountMinor: number, currency = CURRENCY): Money => ({ amountMinor, currency });

export interface Totals {
  itemCount: number;
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
  freeShippingRemainingMinor: number;
}

export function computeTotals(lines: readonly { unitPriceMinor: number; quantity: number }[]): Totals {
  let itemCount = 0;
  let subtotalMinor = 0;
  for (const line of lines) {
    if (!Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) throw new RangeError('price');
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY) {
      throw new RangeError('quantity');
    }
    itemCount += line.quantity;
    subtotalMinor += line.unitPriceMinor * line.quantity;
  }
  const shippingMinor =
    itemCount === 0 || subtotalMinor >= FREE_SHIPPING_THRESHOLD_MINOR ? 0 : SHIPPING_FEE_MINOR;
  return {
    itemCount,
    subtotalMinor,
    shippingMinor,
    totalMinor: subtotalMinor + shippingMinor,
    freeShippingRemainingMinor:
      itemCount === 0 ? 0 : Math.max(0, FREE_SHIPPING_THRESHOLD_MINOR - subtotalMinor),
  };
}
