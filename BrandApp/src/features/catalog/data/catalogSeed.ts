import type { SqlDatabase, SqlExecutor } from '@/core/database/types';
import { DEFAULT_CURRENCY } from '@/shared/utils/money';

import { catalogExtras, isSeededProductId } from './catalogExtras';

/**
 * Deterministic dummy catalog used until the backend exists. Same input → same rows on
 * every device, so screenshots, tests and bug reports are reproducible.
 *
 * Deliberately includes data that must stay HIDDEN from buyers:
 *  - products of a seller whose approval is still `pending`
 *  - `draft` products
 */
export const CATALOG_SEED_VERSION = '2';
const SEED_META_KEY = 'seed.catalog';
const BASE_TIME = Date.parse('2026-10-01T00:00:00.000Z');
const PRODUCTS_PER_CATEGORY = 8;

interface CategorySeed {
  slug: string;
  name: string;
  noun: string;
  sizes: readonly string[];
  priceRupees: readonly [min: number, max: number];
}

const CATEGORIES: readonly CategorySeed[] = [
  {
    slug: 'kurtas',
    name: 'Kurtas',
    noun: 'Kurta',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    priceRupees: [599, 2499],
  },
  {
    slug: 'shirts',
    name: 'Shirts',
    noun: 'Shirt',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    priceRupees: [699, 2999],
  },
  {
    slug: 't-shirts',
    name: 'T-Shirts',
    noun: 'T-Shirt',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    priceRupees: [299, 1299],
  },
  {
    slug: 'jeans',
    name: 'Jeans',
    noun: 'Jeans',
    sizes: ['28', '30', '32', '34', '36'],
    priceRupees: [899, 3499],
  },
  {
    slug: 'dresses',
    name: 'Dresses',
    noun: 'Dress',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    priceRupees: [999, 4999],
  },
  {
    slug: 'sarees',
    name: 'Sarees',
    noun: 'Saree',
    sizes: ['Free Size'],
    priceRupees: [1499, 9999],
  },
  {
    slug: 'jackets',
    name: 'Jackets',
    noun: 'Jacket',
    sizes: ['S', 'M', 'L', 'XL'],
    priceRupees: [1499, 5999],
  },
  {
    slug: 'ethnic-sets',
    name: 'Ethnic Sets',
    noun: 'Ethnic Set',
    sizes: ['S', 'M', 'L', 'XL'],
    priceRupees: [1299, 6999],
  },
];

export const SEED_SELLERS = [
  { id: 'sel_001', name: 'Indigo Threads', status: 'approved' },
  { id: 'sel_002', name: 'Loom & Weave', status: 'approved' },
  { id: 'sel_003', name: 'Urban Stitch', status: 'approved' },
  { id: 'sel_004', name: 'Heritage Handloom', status: 'approved' },
  { id: 'sel_005', name: 'Pending Looms', status: 'pending' },
] as const;

const ADJECTIVES = [
  'Classic',
  'Indigo',
  'Ivory',
  'Rust',
  'Olive',
  'Charcoal',
  'Mustard',
  'Teal',
  'Maroon',
  'Sage',
];
const FABRICS = ['Cotton', 'Linen', 'Khadi', 'Silk Blend', 'Denim', 'Rayon', 'Chanderi', 'Modal'];
const COLOURS = ['Black', 'White', 'Navy', 'Maroon', 'Olive', 'Mustard', 'Beige', 'Teal'];

/* eslint-disable no-bitwise -- mulberry32 is defined in terms of 32-bit integer operations */
/** mulberry32: tiny deterministic PRNG (NOT for security — seed data only). */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* eslint-enable no-bitwise */

function pick<T>(random: () => number, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error('pick() from empty list');
  return item;
}

/** Rupees rounded to a ₹…99 price point, returned in paise. */
function pricePaise(random: () => number, [min, max]: readonly [number, number]): number {
  const rupees = Math.floor((min + random() * (max - min)) / 100) * 100 + 99;
  return Math.min(Math.max(rupees, min), max) * 100;
}

async function insertCatalog(tx: SqlExecutor): Promise<void> {
  const random = createRandom(20261001);
  const createdAt = new Date(BASE_TIME).toISOString();

  for (const seller of SEED_SELLERS) {
    await tx.execute(
      'INSERT INTO sellers (id, display_name, status, created_at) VALUES (?, ?, ?, ?)',
      [seller.id, seller.name, seller.status, createdAt],
    );
  }

  let productNumber = 0;
  for (const [categoryIndex, category] of CATEGORIES.entries()) {
    const categoryId = `cat_${category.slug}`;
    await tx.execute('INSERT INTO categories (id, slug, name, position) VALUES (?, ?, ?, ?)', [
      categoryId,
      category.slug,
      category.name,
      categoryIndex,
    ]);

    for (let i = 0; i < PRODUCTS_PER_CATEGORY; i++) {
      productNumber++;
      const id = `prd_${String(productNumber).padStart(4, '0')}`;
      const seller = SEED_SELLERS[productNumber % SEED_SELLERS.length] ?? SEED_SELLERS[0];
      const status = productNumber % 11 === 0 ? 'draft' : 'active';
      const fabric = pick(random, FABRICS);
      const title = `${pick(random, ADJECTIVES)} ${fabric} ${category.noun}`;
      const price = pricePaise(random, category.priceRupees);
      const timestamp = new Date(BASE_TIME + productNumber * 3_600_000).toISOString();

      await tx.execute(
        `INSERT INTO products (id, seller_id, category_id, title, description, price_minor, currency, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          seller.id,
          categoryId,
          title,
          `${title} in breathable ${fabric.toLowerCase()}, tailored by ${
            seller.name
          }. Machine wash cold.`,
          price,
          DEFAULT_CURRENCY,
          status,
          timestamp,
          timestamp,
        ],
      );

      const imageCount = 1 + Math.floor(random() * 3);
      for (let position = 0; position < imageCount; position++) {
        await tx.execute(
          'INSERT INTO product_images (product_id, position, url) VALUES (?, ?, ?)',
          [id, position, `https://picsum.photos/seed/${id}-${position}/600/800`],
        );
      }

      const colours = new Set([pick(random, COLOURS), pick(random, COLOURS)]);
      for (const colour of colours) {
        for (const size of category.sizes) {
          const stock = random() < 0.15 ? 0 : Math.floor(random() * 25);
          const sku = `${id}-${size}-${colour}`.toUpperCase().replace(/\s+/g, '');
          await tx.execute(
            `INSERT INTO product_variants (id, product_id, size, colour, sku, price_minor, stock)
             VALUES (?, ?, ?, ?, ?, NULL, ?)`,
            [`var_${sku.toLowerCase()}`, id, size, colour, sku, stock],
          );
        }
      }
    }
  }
}

/** Seed v2: MRP + rating summary for the seeded products (same numbers as the backend seed). */
async function enrichSeededProducts(tx: SqlExecutor): Promise<void> {
  const { rows } = await tx.execute('SELECT id, price_minor FROM products');
  for (const row of rows) {
    const id = String(row.id);
    if (!isSeededProductId(id)) continue;
    const extras = catalogExtras(id, Number(row.price_minor));
    await tx.execute(
      'UPDATE products SET mrp_minor = ?, rating_avg = ?, rating_count = ? WHERE id = ?',
      [extras.mrpMinor, extras.ratingAverage, extras.ratingCount, id],
    );
  }
}

/** Seeds once per seed version; safe to call on every launch. Returns true if it seeded. */
export async function seedCatalog(db: SqlDatabase): Promise<boolean> {
  const { rows } = await db.execute('SELECT value FROM app_meta WHERE key = ?', [SEED_META_KEY]);
  if (rows[0]?.value === CATALOG_SEED_VERSION) {
    return false;
  }
  await db.transaction(async tx => {
    // v1 → v2 upgrade keeps the existing rows (and users' carts/orders) and only adds MRP + ratings.
    if (rows[0]?.value !== '1') {
      await insertCatalog(tx);
    }
    await enrichSeededProducts(tx);
    await tx.execute('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [
      SEED_META_KEY,
      CATALOG_SEED_VERSION,
    ]);
  });
  return true;
}
