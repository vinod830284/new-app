/**
 * Price input → integer paise, by STRING arithmetic (never parseFloat: 1299.99 * 100 is not exact).
 * Accepts "1299", "1,299", "1299.5", "₹ 1,299.50". Rejects negatives, more than 2 decimals and
 * amounts above MAX_PRICE_MINOR.
 */
export const MIN_PRICE_MINOR = 100; // ₹1
export const MAX_PRICE_MINOR = 10_000_000; // ₹1,00,000

export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  const match = /^(\d{1,7})(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const rupees = Number(match[1]);
  const paise = Number((match[2] ?? '').padEnd(2, '0'));
  const minor = rupees * 100 + paise;
  return Number.isSafeInteger(minor) && minor >= MIN_PRICE_MINOR && minor <= MAX_PRICE_MINOR
    ? minor
    : null;
}

/** Paise → the editable text ("1299.50", "1299" for whole rupees). */
export function formatRupeesInput(minor: number): string {
  const rupees = Math.floor(minor / 100);
  const paise = minor % 100;
  return paise === 0 ? String(rupees) : `${rupees}.${String(paise).padStart(2, '0')}`;
}
