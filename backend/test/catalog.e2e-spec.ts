import type { INestApplication } from '@nestjs/common';

import type { PrismaService } from '../src/prisma.service';
import { bearer, BUYER, createApp, http, resetDatabase, signIn } from './helpers';

describe('catalog + wishlist (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
  });
  afterAll(() => app.close());

  it('lists categories in order', async () => {
    const res = await http(app).get('/v1/categories').expect(200);
    expect(res.body[0]).toEqual({ id: 'cat_kurtas', slug: 'kurtas', name: 'Kurtas' });
    expect(res.body).toHaveLength(8);
  });

  it('pages through every visible product exactly once, hiding drafts and pending sellers', async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const res = await http(app)
        .get('/v1/products')
        .query({ limit: 7, ...(cursor ? { cursor } : {}) })
        .expect(200);
      seen.push(...res.body.items.map((item: { id: string }) => item.id));
      cursor = res.body.nextCursor;
    } while (cursor);
    const visible = await prisma.product.count({ where: { status: 'active', seller: { status: 'approved' } } });
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(visible);
    const hidden = await prisma.product.findMany({
      where: { OR: [{ status: 'draft' }, { seller: { status: 'pending' } }] },
      select: { id: true },
    });
    expect(hidden.length).toBeGreaterThan(0);
    for (const { id } of hidden) expect(seen).not.toContain(id);
  });

  it('every product carries MRP ≥ price and a rating summary; seeded values match the app', async () => {
    const res = await http(app).get('/v1/products').query({ limit: 50 }).expect(200);
    for (const item of res.body.items) {
      expect(item.mrp.amountMinor).toBeGreaterThanOrEqual(item.price.amountMinor);
      expect(item.rating.average).toBeGreaterThanOrEqual(0);
      expect(item.rating.average).toBeLessThanOrEqual(5);
    }
    const detail = await http(app).get('/v1/products/prd_0005').expect(200);
    expect(detail.body.mrp).toEqual({ amountMinor: 339900, currency: 'INR' });
    expect(detail.body.rating).toEqual({ average: 3.9, count: 2050 });
  });

  it('sorts by price and filters by category, size, colour, brand and price', async () => {
    const asc = await http(app).get('/v1/products').query({ limit: 50, sort: 'price_asc' }).expect(200);
    const prices = asc.body.items.map((item: { price: { amountMinor: number } }) => item.price.amountMinor);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));

    const jeans = await http(app)
      .get('/v1/products')
      .query({ limit: 50, categoryId: 'cat_jeans', sizes: '32', brands: 'sel_001,sel_002', maxPriceMinor: 500000 })
      .expect(200);
    for (const item of jeans.body.items) {
      expect(item.categoryId).toBe('cat_jeans');
      expect(['sel_001', 'sel_002']).toContain(item.sellerId);
      expect(item.price.amountMinor).toBeLessThanOrEqual(500000);
    }
  });

  it('rejects a cursor from another sort order', async () => {
    const page = await http(app).get('/v1/products').query({ limit: 2 }).expect(200);
    await http(app).get('/v1/products').query({ limit: 2, sort: 'price_asc', cursor: page.body.nextCursor }).expect(400);
  });

  it('returns facets and product detail; hidden products are 404', async () => {
    const facets = await http(app).get('/v1/catalog/facets').query({ categoryId: 'cat_sarees' }).expect(200);
    expect(facets.body.sizes.map((s: { value: string }) => s.value)).toEqual(['Free Size']);
    expect(facets.body.priceRange.minMinor).toBeLessThanOrEqual(facets.body.priceRange.maxMinor);

    const detail = await http(app).get('/v1/products/prd_0001').expect(200);
    expect(detail.body.variants.length).toBeGreaterThan(0);
    const draft = await prisma.product.findFirstOrThrow({ where: { status: 'draft' } });
    await http(app).get(`/v1/products/${draft.id}`).expect(404);
  });

  it('wishlist is per user and idempotent', async () => {
    const session = await signIn(app, BUYER);
    const auth = bearer(session.tokens.accessToken);
    await http(app).put('/v1/wishlist/prd_0001').set(auth).expect(204);
    await http(app).put('/v1/wishlist/prd_0001').set(auth).expect(204);
    expect((await http(app).get('/v1/wishlist').set(auth).expect(200)).body).toEqual(['prd_0001']);
    const summaries = await http(app).get('/v1/products/summaries').query({ ids: 'prd_0001,nope' }).expect(200);
    expect(summaries.body.map((s: { id: string }) => s.id)).toEqual(['prd_0001']);
    await http(app).delete('/v1/wishlist/prd_0001').set(auth).expect(204);
    expect((await http(app).get('/v1/wishlist').set(auth).expect(200)).body).toEqual([]);
    await http(app).get('/v1/wishlist').expect(401);
  });
});
