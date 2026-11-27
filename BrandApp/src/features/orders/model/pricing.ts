/**
 * Order pricing in INTEGER PAISE. Pure and deterministic: the same function prices the cart shown to
 * the user and the order the "server" (repository) stores, and it's what the tests pin down.
 *
 * Rules (the backend will own these; values in docs/api/orders.md):
 *  - prices include GST (Indian MRP convention): no tax line is added
 *  - shipping: SHIPPING_FEE_MINOR below FREE_SHIPPING_THRESHOLD_MINOR subtotal, else free
 *  - quantities are integers 1..MAX_QUANTITY per line
 * Every intermediate value is checked to stay a safe integer: money never touches floats.
 */
export const FREE_SHIPPING_THRESHOLD_MINOR = 99_900; // ₹999
export const SHIPPING_FEE_MINOR = 9_900; // ₹99
export const MAX_QUANTITY = 10;

export interface PricedLine {
  unitPriceMinor: number;
  quantity: number;
}

export interface Totals {
  itemCount: number;
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
  /** How much more to spend for free shipping (0 when already free or the cart is empty). */
  freeShippingRemainingMinor: number;
}

function assertMinor(value: number, what: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${what} must be a non-negative integer number of paise, got ${value}`);
  }
}

export function lineTotalMinor({ unitPriceMinor, quantity }: PricedLine): number {
  assertMinor(unitPriceMinor, 'Unit price');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new RangeError(`Quantity must be an integer from 1 to ${MAX_QUANTITY}, got ${quantity}`);
  }
  const total = unitPriceMinor * quantity;
  assertMinor(total, 'Line total');
  return total;
}

export function computeTotals(lines: readonly PricedLine[]): Totals {
  let subtotalMinor = 0;
  let itemCount = 0;
  for (const line of lines) {
    subtotalMinor += lineTotalMinor(line);
    itemCount += line.quantity;
  }
  assertMinor(subtotalMinor, 'Subtotal');
  const shippingMinor =
    lines.length === 0 || subtotalMinor >= FREE_SHIPPING_THRESHOLD_MINOR ? 0 : SHIPPING_FEE_MINOR;
  const totalMinor = subtotalMinor + shippingMinor;
  assertMinor(totalMinor, 'Total');
  return {
    itemCount,
    subtotalMinor,
    shippingMinor,
    totalMinor,
    freeShippingRemainingMinor:
      lines.length === 0 ? 0 : Math.max(0, FREE_SHIPPING_THRESHOLD_MINOR - subtotalMinor),
  };
}
