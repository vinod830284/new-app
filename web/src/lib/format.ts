import type { Money } from './schemas';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
export const formatMoney = (m: Money | number) => inr.format((typeof m === 'number' ? m : m.amountMinor) / 100);
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
export const formatPhone = (e164: string) =>
  e164.startsWith('+91') && e164.length === 13 ? `+91 ${e164.slice(3, 8)} ${e164.slice(8)}` : e164;

/** "1,299.50" → 129950 paise; null when not a valid positive amount (string maths, no floats). */
export function parseRupees(input: string): number | null {
  const value = input.replace(/[,\s₹]/g, '');
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return paise > 0 ? paise : null;
}
export const rupeesFromMinor = (minor: number) =>
  `${Math.floor(minor / 100)}${minor % 100 ? `.${String(minor % 100).padStart(2, '0')}` : ''}`;
