import type { SizeSystem } from '@/core/preferences/preferences.schema';

/**
 * Size conversion. Products store ONE canonical size code (the Indian label); the label shown
 * follows the user's size system. Garment sizing is not fully standardised across brands, so these
 * are common reference charts. Sellers will be able to attach their own chart per product (seller
 * tools phase). A missing mapping always falls back to the canonical code, never to an empty label.
 */
export type SizeChartId = 'alpha' | 'womensDress' | 'waist';

type Chart = Record<string, Partial<Record<SizeSystem, string>>>;

const ALPHA = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'] as const;

export const SIZE_CHARTS: Record<SizeChartId, Chart> = {
  // Letter sizes read the same in every system.
  alpha: Object.fromEntries(ALPHA.map(code => [code, {}])),
  // Women's dresses: India uses UK numbering.
  womensDress: {
    '6': { UK: '6', US: '2', EU: '34' },
    '8': { UK: '8', US: '4', EU: '36' },
    '10': { UK: '10', US: '6', EU: '38' },
    '12': { UK: '12', US: '8', EU: '40' },
    '14': { UK: '14', US: '10', EU: '42' },
    '16': { UK: '16', US: '12', EU: '44' },
    '18': { UK: '18', US: '14', EU: '46' },
  },
  // Trousers/jeans: waist in inches (IN/UK/US); EU uses waist + 16.
  waist: {
    '28': { EU: '44' },
    '30': { EU: '46' },
    '32': { EU: '48' },
    '34': { EU: '50' },
    '36': { EU: '52' },
    '38': { EU: '54' },
  },
};

export function labelForSize(code: string, system: SizeSystem, chart?: SizeChartId): string {
  if (!chart || system === 'IN') {
    return code;
  }
  return SIZE_CHARTS[chart][code]?.[system] ?? code;
}
