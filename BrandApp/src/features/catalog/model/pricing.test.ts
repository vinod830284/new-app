import { money } from '@/shared/utils/money';

import { compactCount, discountPercent } from './pricing';

describe('discountPercent', () => {
  it.each([
    [239_900, 339_900, 29],
    [79_900, 79_900, 0],
    [449_900, 719_900, 38],
    [100, 0, 0],
    [500, 400, 0],
  ])('price %i, MRP %i → %i%%', (price, mrp, expected) => {
    expect(discountPercent(money(price), money(mrp))).toBe(expected);
  });
});

describe('compactCount', () => {
  it.each([
    [0, '0'],
    [674, '674'],
    [2050, '2.1k'],
    [2000, '2k'],
    [12_400, '12.4k'],
  ])('%i → %s', (n, out) => expect(compactCount(n)).toBe(out));
});
