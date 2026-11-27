import type { INestApplication } from '@nestjs/common';

import type { PrismaService } from '../src/prisma.service';
import { bearer, BUYER, createApp, http, resetDatabase, SELLER, signIn } from './helpers';

const DRAFT = {
  title: 'Sage Linen Kurta',
  description: 'Soft linen.',
  categoryId: 'cat_kurtas',
  priceMinor: 149900,
  variants: [
    { size: 'M', colour: 'Sage', stock: 5 },
    { size: 'L', colour: 'Sage', stock: 3 },
  ],
  images: [] as string[],
  status: 'draft',
};

describe('seller (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seller: { Authorization: string };
  let buyer: { Authorization: string };

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
    seller = bearer((await signIn(app, SELLER)).tokens.accessToken);
    buyer = bearer((await signIn(app, BUYER)).tokens.accessToken);
  });
  afterAll(() => app.close());

  it('refuses buyers', async () => {
    expect((await http(app).get('/v1/seller/dashboard').set(buyer).expect(403)).body.code).toBe('not_allowed');
    await http(app).post('/v1/seller/products').set(buyer).send(DRAFT).expect(403);
  });

  it('shows only the caller\'s products; other sellers\' are 404', async () => {
    const list = await http(app).get('/v1/seller/products').set(seller).expect(200);
    const own = await prisma.product.count({ where: { sellerId: 'sel_001' } });
    expect(list.body).toHaveLength(own);
    const foreign = await prisma.product.findFirstOrThrow({ where: { sellerId: 'sel_002' } });
    await http(app).get(`/v1/seller/products/${foreign.id}`).set(seller).expect(404);
    await http(app).put(`/v1/seller/products/${foreign.id}`).set(seller).send(DRAFT).expect(404);
  });

  it('creates a draft, refuses publishing without a photo, then publishes', async () => {
    const created = await http(app).post('/v1/seller/products').set(seller).send(DRAFT).expect(201);
    expect(created.body.variants).toHaveLength(2);
    await http(app)
      .post('/v1/seller/products')
      .set(seller)
      .send({ ...DRAFT, status: 'active' })
      .expect(400);
    await http(app).post(`/v1/seller/products/${created.body.id}/status`).set(seller).send({ status: 'active' }).expect(400);
    const photo = 'https://picsum.photos/seed/x/600/800';
    await http(app)
      .put(`/v1/seller/products/${created.body.id}`)
      .set(seller)
      .send({ ...DRAFT, images: [photo], status: 'active' })
      .expect(200);
    await http(app).get(`/v1/products/${created.body.id}`).expect(200); // now visible to buyers
  });

  it('rejects unsafe images and wrong sizes', async () => {
    for (const images of [['javascript:alert(1)'], ['https://evil.example/x.jpg'], ['data:text/html;base64,PGgxPg==']]) {
      await http(app).post('/v1/seller/products').set(seller).send({ ...DRAFT, images }).expect(400);
    }
    await http(app)
      .post('/v1/seller/products')
      .set(seller)
      .send({ ...DRAFT, variants: [{ size: '32', colour: 'Black', stock: 1 }] })
      .expect(400);
  });

  it('stock is compare-and-set: a stale editor gets stock_changed', async () => {
    const created = await http(app).post('/v1/seller/products').set(seller).send(DRAFT).expect(201);
    const variant = created.body.variants.find((v: { size: string }) => v.size === 'M');
    await prisma.productVariant.update({ where: { id: variant.id }, data: { stock: 4 } }); // an order took one
    const res = await http(app)
      .put(`/v1/seller/products/${created.body.id}`)
      .set(seller)
      .send({ ...DRAFT, variants: [{ size: 'M', colour: 'Sage', stock: 9 }, DRAFT.variants[1]], expectedStock: { 'M|Sage': 5 } })
      .expect(409);
    expect(res.body.code).toBe('stock_changed');
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).stock).toBe(4);
  });

  it('ships only its own lines; the order ships when no line is pending', async () => {
    // Buyer orders one item from this seller.
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { stock: { gt: 0 }, product: { sellerId: 'sel_001', status: 'active' } },
    });
    await http(app).post('/v1/cart/items').set(buyer).send({ variantId: variant.id }).expect(200);
    const address = await http(app)
      .post('/v1/addresses')
      .set(buyer)
      .send({ fullName: 'Asha', phone: '+919000000001', line1: '1 Road', city: 'Pune', state: 'MH', pincode: '411001' })
      .expect(201);
    const cart = (await http(app).get('/v1/cart').set(buyer)).body;
    const order = await http(app)
      .post('/v1/orders')
      .set({ ...buyer, 'Idempotency-Key': 'seller-ship-01' })
      .send({ addressId: address.body.id, expectedTotalMinor: cart.totals.totalMinor })
      .expect(201);

    const received = await http(app).get('/v1/seller/orders').set(seller).expect(200);
    expect(received.body.map((o: { id: string }) => o.id)).toContain(order.body.id);
    const dashboard = await http(app).get('/v1/seller/dashboard').set(seller).expect(200);
    expect(dashboard.body.openOrders).toBe(1);

    const shipped = await http(app).post(`/v1/seller/orders/${order.body.id}/ship`).set(seller).expect(200);
    expect(shipped.body.status).toBe('shipped');
    expect((await http(app).post(`/v1/seller/orders/${order.body.id}/ship`).set(seller)).body.code).toBe('not_shippable');
  });
});
