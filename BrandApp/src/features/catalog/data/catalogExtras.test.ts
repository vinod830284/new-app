import { catalogExtras, isSeededProductId } from './catalogExtras';

describe('catalogExtras (seeded MRP + rating)', () => {
  // Values read from the backend database after `npm run db:seed` (../backend/prisma/seed-data.ts):
  // local data and the API must show the same numbers.
  it.each([
    ['prd_0001', 79900, { mrpMinor: 79900, ratingAverage: 3.9, ratingCount: 674 }],
    ['prd_0005', 239900, { mrpMinor: 339900, ratingAverage: 3.9, ratingCount: 2050 }],
    ['prd_0063', 449900, { mrpMinor: 719900, ratingAverage: 3.6, ratingCount: 296 }],
  ])('%s matches the backend seed', (id, price, expected) => {
    expect(catalogExtras(id, price)).toEqual(expected);
  });

  it('never prices MRP below the selling price and keeps ratings in range', () => {
    for (let n = 1; n <= 500; n++) {
      const id = `prd_${String(n).padStart(4, '0')}`;
      const price = 29_900 + n * 1_000;
      const { mrpMinor, ratingAverage, ratingCount } = catalogExtras(id, price);
      expect(mrpMinor).toBeGreaterThanOrEqual(price);
      expect(ratingAverage).toBeGreaterThanOrEqual(3.5);
      expect(ratingAverage).toBeLessThanOrEqual(4.8);
      expect(ratingCount).toBeGreaterThan(0);
    }
  });

  it('only applies to seeded ids', () => {
    expect(isSeededProductId('prd_0042')).toBe(true);
    expect(isSeededProductId('prd_3f2a9c0e1b')).toBe(false);
  });
});
