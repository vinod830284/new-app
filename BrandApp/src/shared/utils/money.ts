import { z } from 'zod';

/**
 * Money is ALWAYS an integer amount in minor units (paise for INR) plus an ISO-4217
 * currency code. Never floats: 0.1 + 0.2 !== 0.3. Formatting for display lives in the
 * preferences/formatting layer, not here.
 */
export const currencyCodeSchema = z.enum(['INR']);
export type CurrencyCode = z.infer<typeof currencyCodeSchema>;

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export interface Money {
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
}

export function money(amountMinor: number, currency: CurrencyCode = DEFAULT_CURRENCY): Money {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError(
      `Money amount must be a non-negative integer in minor units, got ${amountMinor}`,
    );
  }
  return { amountMinor, currency };
}
