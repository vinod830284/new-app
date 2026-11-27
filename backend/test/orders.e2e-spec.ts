import type { INestApplication } from '@nestjs/common';

import type { PrismaService } from '../src/prisma.service';
import { bearer, BUYER, createApp, http, resetDatabase, SELLER, signIn } from './helpers';

const ADDRESS = {
  fullName: 'Asha Buyer',
  phone: '+919000000001',
  line1: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
};

describe('cart, addresses, orders (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: { Authorization: string };
  let variantId: string;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
    auth = bearer((await signIn(app, BUYER)).tokens.accessToken);
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { stock: { gte: 5 }, product: { status: 'active', seller: { status: 'approved' } } },
    });
    variantId = variant.id;
  });
  afterAll(() => app.close());

  it('adds to the cart with server prices and refuses more than the stock', async () => {
    const cart = await http(app).post('/v1/cart/items').set(auth).send({ variantId, quantity: 2 }).expect(200);
    expect(cart.body.lines).toHaveLength(1);
    expect(cart.body.totals.itemCount).toBe(2);
    const variant = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    const res = await http(app).put(`/v1/cart/items/${variantId}`).set(auth).send({ quantity: variant.stock + 1 });
    expect(res.body.code).toBe(variant.stock + 1 > 10 ? 'quantity_invalid' : 'out_of_stock');
  });

  it('validates addresses and makes the first one the default', async () => {
    const bad = await http(app).post('/v1/addresses').set(auth).send({ ...ADDRESS, pincode: '012345' });
    expect(bad.body.code).toBe('address_invalid');
    const created = await http(app).post('/v1/addresses').set(auth).send(ADDRESS).expect(201);
    expect(created.body.isDefault).toBe(true);
  });

  it('refuses an order when the total changed, then places it once per idempotency key', async () => {
    const [address] = (await http(app).get('/v1/addresses').set(auth).expect(200)).body;
    const cart = (await http(app).get('/v1/cart').set(auth).expect(200)).body;
    const before = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });

    const changed = await http(app)
      .post('/v1/orders')
      .set({ ...auth, 'Idempotency-Key': 'key-price-0001' })
      .send({ addressId: address.id, expectedTotalMinor: cart.totals.totalMinor + 1 })
      .expect(409);
    expect(changed.body.code).toBe('price_changed');

    const send = () =>
      http(app)
        .post('/v1/orders')
        .set({ ...auth, 'Idempotency-Key': 'key-order-0001' })
        .send({ addressId: address.id, expectedTotalMinor: cart.totals.totalMinor });
    const first = await send().expect(201);
    const replay = await send().expect(201);
    expect(replay.body.id).toBe(first.body.id);
    expect(first.body.total.amountMinor).toBe(cart.totals.totalMinor);
    expect(first.body.shipTo.city).toBe('Bengaluru');

    const after = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    expect(after.stock).toBe(before.stock - 2);
    expect((await http(app).get('/v1/cart').set(auth).expect(200)).body.lines).toHaveLength(0);
    expect(await prisma.order.count()).toBe(1);
  });

  it('another user cannot see the order or use the address', async () => {
    const [order] = (await http(app).get('/v1/orders').set(auth).expect(200)).body;
    const [address] = (await http(app).get('/v1/addresses').set(auth).expect(200)).body;
    const other = bearer((await signIn(app, SELLER)).tokens.accessToken);
    await http(app).get(`/v1/orders/${order.id}`).set(other).expect(404);
    await http(app).delete(`/v1/addresses/${address.id}`).set(other).expect(404);
    await http(app).post('/v1/cart/items').set(other).send({ variantId }).expect(200);
    const res = await http(app)
      .post('/v1/orders')
      .set({ ...other, 'Idempotency-Key': 'key-other-0001' })
      .send({ addressId: address.id, expectedTotalMinor: 1 });
    expect(res.body.code).toBe('address_required');
  });

  it('does not oversell: two buyers racing for the last unit, exactly one wins', async () => {
    await prisma.productVariant.update({ where: { id: variantId }, data: { stock: 1 } });
    const buyer = auth;
    const seller = bearer((await signIn(app, SELLER)).tokens.accessToken);
    for (const who of [buyer, seller]) {
      await http(app).put(`/v1/cart/items/${variantId}`).set(who).send({ quantity: 0 });
      await http(app).post('/v1/cart/items').set(who).send({ variantId }).expect(200);
    }
    await http(app).post('/v1/addresses').set(seller).send(ADDRESS).expect(201);
    const place = async (who: { Authorization: string }, key: string) => {
      const [address] = (await http(app).get('/v1/addresses').set(who)).body;
      const cart = (await http(app).get('/v1/cart').set(who)).body;
      return http(app)
        .post('/v1/orders')
        .set({ ...who, 'Idempotency-Key': key })
        .send({ addressId: address.id, expectedTotalMinor: cart.totals.totalMinor });
    };
    const results = await Promise.all([place(buyer, 'race-buyer-01'), place(seller, 'race-seller-1')]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock).toBe(0);
  });
});
