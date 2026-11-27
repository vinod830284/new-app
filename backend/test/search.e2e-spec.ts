import type { INestApplication } from '@nestjs/common';

import type { PrismaService } from '../src/prisma.service';
import { bearer, BUYER, createApp, http, resetDatabase, signIn } from './helpers';

interface Item {
  id: string;
  title: string;
  price: { amountMinor: number };
  mrp: { amountMinor: number };
  rating: { average: number; count: number };
  inStock: boolean;
}

describe('listing & search v2 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const visibleWhere = { status: 'active' as const, seller: { status: 'approved' as const } };

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
  });
  afterAll(() => app.close());

  async function walk(query: Record<string, string | number>, pageSize = 7) {
    const pages: Item[][] = [];
    let cursor: string | undefined;
    do {
      const res = await http(app)
        .get('/v1/products')
        .query({ limit: pageSize, ...query, ...(cursor ? { cursor } : {}) })
        .expect(200);
      pages.push(res.body.items);
      cursor = res.body.nextCursor;
    } while (cursor);
    return pages.flat();
  }

  describe('sorts: cursor walks', () => {
    it.each(['newest', 'price_asc', 'price_desc', 'popular', 'discount'])('%s pages with no duplicates or gaps', async sort => {
      const items = await walk({ sort });
      const expected = await prisma.product.count({ where: visibleWhere });
      expect(items).toHaveLength(expected);
      expect(new Set(items.map(i => i.id)).size).toBe(expected);
      const single = await walk({ sort }, 50);
      expect(items.map(i => i.id)).toEqual(single.map(i => i.id));
    });

    it('popular is rating count descending, discount is percent off descending', async () => {
      const popular = await walk({ sort: 'popular' }, 50);
      const counts = popular.map(i => i.rating.count);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
      const discount = await walk({ sort: 'discount' }, 50);
      const bps = discount.map(i => Math.floor(((i.mrp.amountMinor - i.price.amountMinor) * 10000) / i.mrp.amountMinor));
      expect(bps).toEqual([...bps].sort((a, b) => b - a));
      expect(bps[0]).toBeGreaterThan(0);
    });

    it('ties break on id (equal rating counts keep a stable order across pages)', async () => {
      const first = await prisma.product.findFirstOrThrow({ where: { id: { not: '' } }, orderBy: { id: 'asc' } });
      const second = await prisma.product.findFirstOrThrow({ where: { id: { gt: first.id }, ...visibleWhere }, orderBy: { id: 'asc' } });
      await prisma.product.updateMany({ where: { id: { in: [first.id, second.id] } }, data: { ratingCount: 999_999 } });
      const items = await walk({ sort: 'popular' }, 1);
      const ids = items.map(i => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id)); // id desc on ties
    });

    it('relevance without search is 400; with search it is the default sort', async () => {
      await http(app).get('/v1/products').query({ limit: 5, sort: 'relevance' }).expect(400);
      await http(app).get('/v1/products').query({ limit: 5, sort: 'relevance', search: '  ' }).expect(400);
      const implicit = await walk({ search: 'kurta' }, 3);
      const explicit = await walk({ search: 'kurta', sort: 'relevance' }, 3);
      expect(implicit.map(i => i.id)).toEqual(explicit.map(i => i.id));
      const all = await walk({ search: 'kurta' }, 50);
      expect(all.map(i => i.id)).toEqual(implicit.map(i => i.id));
      expect(new Set(implicit.map(i => i.id)).size).toBe(implicit.length);
    });

    it('relevance puts the best title match first; other sorts also work with search', async () => {
      const items = await walk({ search: 'Indigo Cotton Kurta' }, 50);
      expect(items[0]?.title).toBe('Indigo Cotton Kurta');
      for (const sort of ['price_asc', 'popular', 'discount', 'newest']) {
        const seen = await walk({ search: 'kurta', sort }, 2);
        expect(new Set(seen.map(i => i.id)).size).toBe(seen.length);
        expect(seen.length).toBe(items.length > 0 ? (await walk({ search: 'kurta', sort }, 50)).length : 0);
      }
    });

    it('rejects a relevance cursor on another sort and a malformed cursor', async () => {
      const page = await http(app).get('/v1/products').query({ limit: 2, search: 'kurta' }).expect(200);
      await http(app).get('/v1/products').query({ limit: 2, search: 'kurta', sort: 'popular', cursor: page.body.nextCursor }).expect(400);
      await http(app).get('/v1/products').query({ limit: 2, search: 'kurta', cursor: 'garbage' }).expect(400);
    });
  });

  describe('search matching', () => {
    it('keeps substring matching and adds brand/category (full text) and typo tolerance', async () => {
      const sub = await walk({ search: 'kur' }, 50);
      expect(sub.length).toBeGreaterThan(0);
      expect(sub.every(i => /kur/i.test(i.title))).toBe(true);
      const brand = await walk({ search: 'Urban Stitch' }, 50);
      expect(brand.length).toBeGreaterThan(0);
      const typo = await walk({ search: 'kurat' }, 50);
      expect(typo.length).toBeGreaterThan(0);
      expect(typo.every(i => /kurta/i.test(i.title))).toBe(true);
      const jeans = await walk({ search: 'jens' }, 50);
      expect(jeans.every(i => /jeans/i.test(i.title))).toBe(true);
    });

    it('treats search text literally (no wildcard or syntax injection)', async () => {
      const res = await http(app).get('/v1/products').query({ limit: 50, search: "%' OR 1=1 --" }).expect(200);
      expect(res.body.items).toHaveLength(0);
      await http(app).get('/v1/products').query({ limit: 50, search: '&|!():*' }).expect(200);
    });
  });

  describe('filters', () => {
    it('minRating leaves out lower-rated and unrated products', async () => {
      const unrated = await prisma.product.findFirstOrThrow({ where: visibleWhere, orderBy: { id: 'asc' } });
      await prisma.product.update({ where: { id: unrated.id }, data: { ratingCount: 0, ratingAvg: 0 } });
      const items = await walk({ minRating: 4 }, 50);
      expect(items.length).toBeGreaterThan(0);
      expect(items.every(i => i.rating.average >= 4 && i.rating.count > 0)).toBe(true);
      const manual = await prisma.product.count({ where: { ...visibleWhere, ratingCount: { gt: 0 }, ratingAvg: { gte: 4 } } });
      expect(items).toHaveLength(manual);
      const all = await walk({ minRating: 1 }, 50);
      expect(all.map(i => i.id)).not.toContain(unrated.id);
      await http(app).get('/v1/products').query({ limit: 5, minRating: 6 }).expect(400);
    });

    it('inStock=true keeps only products with a variant in stock', async () => {
      const victim = await prisma.product.findFirstOrThrow({ where: { ...visibleWhere, variants: { some: {} } }, orderBy: { id: 'desc' } });
      await prisma.productVariant.updateMany({ where: { productId: victim.id }, data: { stock: 0 } });
      const items = await walk({ inStock: 'true' }, 50);
      expect(items.every(i => i.inStock)).toBe(true);
      expect(items.map(i => i.id)).not.toContain(victim.id);
      const manual = await prisma.product.count({ where: { ...visibleWhere, variants: { some: { stock: { gt: 0 } } } } });
      expect(items).toHaveLength(manual);
      const everything = await walk({ inStock: 'false' }, 50);
      expect(everything.map(i => i.id)).toContain(victim.id);
    });

    it('combines search, category, rating, stock, price and sort with a clean cursor walk', async () => {
      const query = { search: 'kurta', categoryId: 'cat_kurtas', minRating: 3, inStock: 'true', maxPriceMinor: 10_000_000, sort: 'discount' };
      const small = await walk(query, 2);
      const big = await walk(query, 50);
      expect(small.map(i => i.id)).toEqual(big.map(i => i.id));
      expect(big.length).toBeGreaterThan(0);
      expect(big.every(i => i.inStock && i.rating.average >= 3 && /kurta/i.test(i.title))).toBe(true);
    });
  });

  describe('GET /v1/catalog/facets', () => {
    it('counts each product once per size, colour and brand, matching a manual count', async () => {
      const res = await http(app).get('/v1/catalog/facets').expect(200);
      const products = await prisma.product.findMany({ where: visibleWhere, include: { variants: true } });
      const manual = (pick: (v: { size: string; colour: string }) => string) => {
        const counts = new Map<string, number>();
        for (const p of products) for (const value of new Set(p.variants.map(pick))) counts.set(value, (counts.get(value) ?? 0) + 1);
        return counts;
      };
      const sizes = manual(v => v.size);
      expect(res.body.sizes).toHaveLength(sizes.size);
      for (const { value, count } of res.body.sizes) expect(count).toBe(sizes.get(value));
      const colours = manual(v => v.colour);
      expect(res.body.colours).toHaveLength(colours.size);
      for (const { value, count } of res.body.colours) expect(count).toBe(colours.get(value));
      const brands = new Map<string, number>();
      for (const p of products) brands.set(p.sellerId, (brands.get(p.sellerId) ?? 0) + 1);
      expect(res.body.brands).toHaveLength(brands.size);
      for (const b of res.body.brands) expect(b.count).toBe(brands.get(b.id));
      const rated = (min: number) => products.filter(p => p.ratingCount > 0 && p.ratingAvg >= min).length;
      expect(res.body.ratings).toEqual([
        { minRating: 4, count: rated(4) },
        { minRating: 3, count: rated(3) },
      ]);
      expect(res.body.inStockCount).toBe(products.filter(p => p.variants.some(v => v.stock > 0)).length);
      const prices = products.map(p => p.priceMinor);
      expect(res.body.priceRange).toEqual({ minMinor: Math.min(...prices), maxMinor: Math.max(...prices) });
    });

    it('is scoped by category and search only, using the same matching as the list', async () => {
      const res = await http(app).get('/v1/catalog/facets').query({ categoryId: 'cat_kurtas', search: 'kurat', minRating: 4, brands: 'x' }).expect(200);
      const listed = await walk({ categoryId: 'cat_kurtas', search: 'kurat' }, 50);
      const total = res.body.brands.reduce((sum: number, b: { count: number }) => sum + b.count, 0);
      expect(total).toBe(listed.length);
      expect(res.body.ratings[1].count).toBeLessThanOrEqual(listed.length);
    });

    it('never counts drafts or pending sellers, and returns zeros for no match', async () => {
      const empty = await http(app).get('/v1/catalog/facets').query({ search: 'zzzzqqq' }).expect(200);
      expect(empty.body).toEqual({
        sizes: [], colours: [], brands: [], priceRange: null,
        ratings: [{ minRating: 4, count: 0 }, { minRating: 3, count: 0 }], inStockCount: 0,
      });
    });
  });

  describe('GET /v1/search/suggest', () => {
    it('suggests products, categories and brands by prefix', async () => {
      const res = await http(app).get('/v1/search/suggest').query({ q: 'kur' }).expect(200);
      expect(res.body.products.length).toBeGreaterThan(0);
      expect(res.body.products.length).toBeLessThanOrEqual(5);
      expect(res.body.products[0]).toEqual({ id: expect.any(String), title: expect.stringMatching(/kur/i), thumbnailUrl: expect.anything() });
      expect(res.body.categories).toEqual([{ id: 'cat_kurtas', name: 'Kurtas' }]);
      expect(res.body.didYouMean).toBeUndefined();
      const brand = await http(app).get('/v1/search/suggest').query({ q: 'indigo' }).expect(200);
      expect(brand.body.brands.map((b: { name: string }) => b.name)).toContain('Indigo Threads');
    });

    it('hides brands that are not approved', async () => {
      const res = await http(app).get('/v1/search/suggest').query({ q: 'Pending Looms' }).expect(200);
      expect(res.body.brands).toEqual([]);
    });

    it.each([
      ['kurat', 'kurta'],
      ['jens', 'jeans'],
      ['indigo kurat', 'indigo kurta'],
    ])('didYouMean: %s -> %s', async (q, expected) => {
      const res = await http(app).get('/v1/search/suggest').query({ q }).expect(200);
      expect(res.body.didYouMean).toBe(expected);
    });

    it('has no didYouMean when nothing is close, and validates q (2-100 chars)', async () => {
      const res = await http(app).get('/v1/search/suggest').query({ q: 'zzqxj' }).expect(200);
      expect(res.body).toEqual({ products: [], categories: [], brands: [] });
      await http(app).get('/v1/search/suggest').query({ q: 'k' }).expect(400);
      await http(app).get('/v1/search/suggest').query({ q: ' k ' }).expect(400);
      await http(app).get('/v1/search/suggest').query({ q: 'x'.repeat(101) }).expect(400);
      await http(app).get('/v1/search/suggest').expect(400);
    });
  });

  describe('/v1/me/recently-viewed', () => {
    let token: string;
    let ids: string[];

    beforeAll(async () => {
      token = (await signIn(app, BUYER)).tokens.accessToken;
      ids = (await prisma.product.findMany({ where: visibleWhere, orderBy: { id: 'asc' }, select: { id: true } })).map(p => p.id);
    });

    it('requires sign-in', async () => {
      await http(app).get('/v1/me/recently-viewed').expect(401);
      await http(app).post('/v1/me/recently-viewed').send({ productIds: [ids[0]] }).expect(401);
    });

    it('records newest-first, moves a re-viewed product to the top, ignores unknown ids', async () => {
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: [ids[0], 'nope', ids[1], ids[2]] }).expect(204);
      let res = await http(app).get('/v1/me/recently-viewed').set(bearer(token)).expect(200);
      expect(res.body).toEqual([ids[0], ids[1], ids[2]]);
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: [ids[2], ids[2]] }).expect(204);
      res = await http(app).get('/v1/me/recently-viewed').set(bearer(token)).expect(200);
      expect(res.body).toEqual([ids[2], ids[0], ids[1]]);
    });

    it('validates the body', async () => {
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: [] }).expect(400);
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: Array(21).fill('a') }).expect(400);
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({}).expect(400);
    });

    it('keeps only the newest 20 per user and is private to the user', async () => {
      const user = await prisma.user.findFirstOrThrow({ where: { phone: BUYER } });
      await prisma.recentlyViewed.deleteMany({});
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: ids.slice(0, 20) }).expect(204);
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: ids.slice(20, 25) }).expect(204);
      const res = await http(app).get('/v1/me/recently-viewed').set(bearer(token)).expect(200);
      expect(res.body).toEqual([...ids.slice(20, 25), ...ids.slice(0, 15)]);
      expect(await prisma.recentlyViewed.count({ where: { userId: user.id } })).toBe(20);
      const seller = await signIn(app, '+919000000002');
      const other = await http(app).get('/v1/me/recently-viewed').set(bearer(seller.tokens.accessToken)).expect(200);
      expect(other.body).toEqual([]);
    });

    it('hides inactive products and products of unapproved sellers', async () => {
      await prisma.recentlyViewed.deleteMany({});
      const draft = await prisma.product.findFirstOrThrow({ where: { status: 'draft' } });
      const pending = await prisma.product.findFirstOrThrow({ where: { seller: { status: 'pending' } } });
      await http(app).post('/v1/me/recently-viewed').set(bearer(token)).send({ productIds: [draft.id, pending.id, ids[0]] }).expect(204);
      const res = await http(app).get('/v1/me/recently-viewed').set(bearer(token)).expect(200);
      expect(res.body).toEqual([ids[0]]);
    });
  });
});
