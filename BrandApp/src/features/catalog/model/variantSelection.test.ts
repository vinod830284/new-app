import { money } from '@/shared/utils/money';

import type { ProductVariant } from './types';
import { selectVariant, sizeOptions } from './variantSelection';

const v = (size: string, colour: string, stock: number): ProductVariant => ({
  id: `${size}-${colour}`,
  size,
  colour,
  sku: `${size}-${colour}`,
  price: money(149_900),
  stock,
});
const variants = [v('L', 'Black', 0), v('S', 'Black', 3), v('M', 'Navy', 9), v('M', 'Black', 1)];

it('lists the sizes of a colour in display order with stock', () => {
  expect(sizeOptions(variants, 'Black')).toEqual([
    { size: 'S', inStock: true },
    { size: 'M', inStock: true },
    { size: 'L', inStock: false },
  ]);
  expect(sizeOptions(variants, 'Navy')).toEqual([{ size: 'M', inStock: true }]);
});

it('selects a variant only when colour and size are both chosen', () => {
  expect(selectVariant(variants, 'Black', 'M')?.stock).toBe(1);
  expect(selectVariant(variants, 'Black', undefined)).toBeUndefined();
  expect(selectVariant(variants, 'Navy', 'L')).toBeUndefined();
});
