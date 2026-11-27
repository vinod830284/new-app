import type { Money } from '@/shared/utils/money';

/** Whole-percent discount from MRP (0 when there is none). Derived on every client, never stored. */
export function discountPercent(price: Money, mrp: Money): number {
  if (mrp.amountMinor <= price.amountMinor || mrp.amountMinor === 0) return 0;
  return Math.round(((mrp.amountMinor - price.amountMinor) / mrp.amountMinor) * 100);
}

/** 674 → "674", 2050 → "2k", 12_400 → "12.4k" (rating counts on cards). */
export function compactCount(count: number): string {
  if (count < 1000) return String(count);
  const thousands = Math.round(count / 100) / 10;
  return `${Number.isInteger(thousands) ? thousands.toFixed(0) : thousands.toFixed(1)}k`;
}
