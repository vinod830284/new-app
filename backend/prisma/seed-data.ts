/**
 * Deterministic dummy data, generated EXACTLY like the app's local seed
 * (BrandApp/src/features/catalog/data/catalogSeed.ts + auth/data/demoAccounts.ts): same ids, titles,
 * prices, stock. So the app shows the same catalog on local data and on the API.
 */
const BASE_TIME = Date.parse('2026-10-01T00:00:00.000Z');
const PRODUCTS_PER_CATEGORY = 8;

const CATEGORIES = [
  { slug: 'kurtas', name: 'Kurtas', noun: 'Kurta', sizes: ['S', 'M', 'L', 'XL', 'XXL'], priceRupees: [599, 2499] },
  { slug: 'shirts', name: 'Shirts', noun: 'Shirt', sizes: ['S', 'M', 'L', 'XL', 'XXL'], priceRupees: [699, 2999] },
  { slug: 't-shirts', name: 'T-Shirts', noun: 'T-Shirt', sizes: ['XS', 'S', 'M', 'L', 'XL'], priceRupees: [299, 1299] },
  { slug: 'jeans', name: 'Jeans', noun: 'Jeans', sizes: ['28', '30', '32', '34', '36'], priceRupees: [899, 3499] },
  { slug: 'dresses', name: 'Dresses', noun: 'Dress', sizes: ['XS', 'S', 'M', 'L', 'XL'], priceRupees: [999, 4999] },
  { slug: 'sarees', name: 'Sarees', noun: 'Saree', sizes: ['Free Size'], priceRupees: [1499, 9999] },
  { slug: 'jackets', name: 'Jackets', noun: 'Jacket', sizes: ['S', 'M', 'L', 'XL'], priceRupees: [1499, 5999] },
  { slug: 'ethnic-sets', name: 'Ethnic Sets', noun: 'Ethnic Set', sizes: ['S', 'M', 'L', 'XL'], priceRupees: [1299, 6999] },
] as const;

export const SEED_SELLERS = [
  { id: 'sel_001', name: 'Indigo Threads', status: 'approved' },
  { id: 'sel_002', name: 'Loom & Weave', status: 'approved' },
  { id: 'sel_003', name: 'Urban Stitch', status: 'approved' },
  { id: 'sel_004', name: 'Heritage Handloom', status: 'approved' },
  { id: 'sel_005', name: 'Pending Looms', status: 'pending' },
] as const;

export const DEMO_ACCOUNTS = [
  { id: 'usr_demo_buyer', phone: '+919000000001', displayName: 'Asha Buyer', sellerId: null },
  { id: 'usr_demo_seller', phone: '+919000000002', displayName: 'Ravi Seller', sellerId: 'sel_001' },
  { id: 'usr_demo_pending', phone: '+919000000003', displayName: 'Meera Pending', sellerId: 'sel_005' },
] as const;

const ADJECTIVES = ['Classic', 'Indigo', 'Ivory', 'Rust', 'Olive', 'Charcoal', 'Mustard', 'Teal', 'Maroon', 'Sage'];
const FABRICS = ['Cotton', 'Linen', 'Khadi', 'Silk Blend', 'Denim', 'Rayon', 'Chanderi', 'Modal'];
const COLOURS = ['Black', 'White', 'Navy', 'Maroon', 'Olive', 'Mustard', 'Beige', 'Teal'];

/* eslint-disable no-bitwise -- mulberry32 (seed data only, NOT for security) */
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

function pricePaise(random: () => number, [min, max]: readonly [number, number]): number {
  const rupees = Math.floor((min + random() * (max - min)) / 100) * 100 + 99;
  return Math.min(Math.max(rupees, min), max) * 100;
}

/** Same formula as BrandApp/src/features/catalog/data/catalogExtras.ts (identical numbers on both sides). */
export function catalogExtras(productId: string, priceMinor: number) {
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
  return { mrpMinor: discounted ? Math.max(mrpRupees * 100, priceMinor) : priceMinor, ratingAverage, ratingCount };
}

export function buildSeed() {
  const random = createRandom(20261001);
  const createdAt = new Date(BASE_TIME);
  const categories = [];
  const products = [];
  const images = [];
  const variants = [];
  let productNumber = 0;
  for (const [position, category] of CATEGORIES.entries()) {
    const categoryId = `cat_${category.slug}`;
    categories.push({ id: categoryId, slug: category.slug, name: category.name, position });
    for (let i = 0; i < PRODUCTS_PER_CATEGORY; i++) {
      productNumber++;
      const id = `prd_${String(productNumber).padStart(4, '0')}`;
      const seller = SEED_SELLERS[productNumber % SEED_SELLERS.length] ?? SEED_SELLERS[0];
      const status = productNumber % 11 === 0 ? ('draft' as const) : ('active' as const);
      const fabric = pick(random, FABRICS);
      const title = `${pick(random, ADJECTIVES)} ${fabric} ${category.noun}`;
      const priceMinor = pricePaise(random, category.priceRupees);
      const timestamp = new Date(BASE_TIME + productNumber * 3_600_000);
      const extras = catalogExtras(id, priceMinor);
      products.push({
        id,
        sellerId: seller.id,
        categoryId,
        title,
        description: `${title} in breathable ${fabric.toLowerCase()}, tailored by ${seller.name}. Machine wash cold.`,
        priceMinor,
        mrpMinor: extras.mrpMinor,
        ratingAvg: extras.ratingAverage,
        ratingCount: extras.ratingCount,
        currency: 'INR',
        status,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      const imageCount = 1 + Math.floor(random() * 3);
      for (let p = 0; p < imageCount; p++) {
        images.push({ productId: id, position: p, url: `https://picsum.photos/seed/${id}-${p}/600/800` });
      }
      const colours = new Set([pick(random, COLOURS), pick(random, COLOURS)]);
      for (const colour of colours) {
        for (const size of category.sizes) {
          const stock = random() < 0.15 ? 0 : Math.floor(random() * 25);
          const sku = `${id}-${size}-${colour}`.toUpperCase().replace(/\s+/g, '');
          variants.push({ id: `var_${sku.toLowerCase()}`, productId: id, size, colour, sku, priceMinor: null, stock });
        }
      }
    }
  }
  return { createdAt, categories, products, images, variants };
}
