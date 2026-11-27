/**
 * Deterministic MRP and rating for the SEEDED dummy catalog (same formula in
 * ../backend/prisma/seed-data.ts, so local data and the API show identical numbers).
 * Not used for seller-created products: those get MRP = price and no rating yet.
 */
export function catalogExtras(
  productId: string,
  priceMinor: number,
): { mrpMinor: number; ratingAverage: number; ratingCount: number } {
  /* eslint-disable no-bitwise -- FNV-1a hash (seed data only, not security) */
  let h = 0x811c9dc5;
  for (let i = 0; i < productId.length; i++) {
    h ^= productId.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const discounted = h % 5 !== 0;
  const factor = 1.15 + (h % 56) / 100;
  const mrpRupees = Math.ceil(((priceMinor / 100) * factor) / 100) * 100 - 1;
  const ratingAverage = Math.round((3.5 + ((h >>> 8) % 14) / 10) * 10) / 10;
  const ratingCount = 8 + ((h >>> 16) % 2400);
  /* eslint-enable no-bitwise */
  return {
    mrpMinor: discounted ? Math.max(mrpRupees * 100, priceMinor) : priceMinor,
    ratingAverage,
    ratingCount,
  };
}

/** Seeded products have ids prd_0001…; seller-created ones don't. */
export const isSeededProductId = (id: string) => /^prd_\d{4}$/.test(id);
