import type { SizeChartId } from '@/core/format/sizeCharts';

/**
 * Display order for size codes: letter sizes in garment order, numeric sizes (waist) ascending,
 * anything unknown last, alphabetically. Stored codes are canonical Indian sizes (see sizeCharts).
 */
const LETTER_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'Free Size'];

function rank(size: string): [number, number, string] {
  const letter = LETTER_ORDER.indexOf(size);
  if (letter >= 0) return [0, letter, size];
  if (/^\d+(\.\d+)?$/.test(size)) return [1, Number(size), size];
  return [2, 0, size];
}

export function compareSizes(a: string, b: string): number {
  const [ga, na, sa] = rank(a);
  const [gb, nb, sb] = rank(b);
  return ga - gb || na - nb || (sa < sb ? -1 : sa > sb ? 1 : 0);
}

/** Which reference chart converts a size code: waist sizes are numeric, garment sizes letters. */
export function sizeChartFor(code: string): SizeChartId {
  return /^\d+$/.test(code) ? 'waist' : 'alpha';
}
