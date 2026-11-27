import type { SqlDatabase } from '@/core/database/types';
import type { User } from '@/features/auth';
import { createLocalAuthRepository } from '@/features/auth/data/localAuthRepository';
import { createAddressRepository } from '@/features/orders/data/addressRepository';
import { createCartRepository } from '@/features/orders/data/cartRepository';
import { createOrderRepository } from '@/features/orders/data/orderRepository';
import { createSeededDatabase, signInDemo } from '@/test/seededDatabase';

import type { ProductDraft } from '../model/productForm';
import { createSellerRepository } from './sellerRepository';

let db: SqlDatabase;
let sellerA: User; // demo seller, owns sel_001
let sellerB: User; // the demo buyer, approved as a second seller
let buyer: User;
const repo = () => createSellerRepository(async () => db);
const code = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e: { code?: string }) => e.code ?? String(e),
  );

const DRAFT: ProductDraft = {
  title: 'Linen Shirt',
  description: 'Breathable.',
  categoryId: 'cat_shirts',
  price: '1,499.50',
  variants: [
    { size: 'M', colour: 'White', stock: 3 },
    { size: 'L', colour: 'White', stock: 1 },
  ],
  images: ['https://picsum.photos/seed/linen/600/800'],
};

beforeEach(async () => {
  db = await createSeededDatabase();
  sellerA = (await signInDemo(db, 'seller')).user;
  const auth = createLocalAuthRepository(async () => db);
  const pending = (await signInDemo(db, 'buyer')).user;
  await auth.applyForSeller(pending.id, 'Asha Studio');
  sellerB = await auth.decideSellerApplication(pending.id, 'approved');
  buyer = (await signInDemo(db, 'pending')).user; // pending applicant = still a buyer
});

describe('seller products', () => {
  it('creates a product with variants, price in paise and photos', async () => {
    const product = await repo().saveProduct(sellerB, DRAFT, 'active');
    expect(product).toMatchObject({ status: 'active', title: 'Linen Shirt' });
    expect(product.price.amountMinor).toBe(149_950);
    expect(product.variants.map(v => [v.size, v.stock])).toEqual([
      ['M', 3],
      ['L', 1],
    ]);
    const { rows } = await db.execute('SELECT seller_id FROM products WHERE id = ?', [product.id]);
    expect(rows[0]?.seller_id).toBe(sellerB.seller!.id);
  });

  it('editing keeps existing variant ids (bags keep working), adds and removes variants', async () => {
    const created = await repo().saveProduct(sellerB, DRAFT, 'draft');
    const mId = created.variants.find(v => v.size === 'M')!.id;
    const updated = await repo().saveProduct(
      sellerB,
      {
        ...DRAFT,
        variants: [
          { size: 'M', colour: 'White', stock: 9 },
          { size: 'XL', colour: 'Navy', stock: 2 },
        ],
      },
      'draft',
      created.id,
    );
    expect(updated.variants.find(v => v.size === 'M')).toMatchObject({ id: mId, stock: 9 });
    expect(updated.variants.map(v => v.size).sort()).toEqual(['M', 'XL']);
  });

  it('a save never undoes stock that orders took meanwhile (compare-and-set)', async () => {
    const created = await repo().saveProduct(sellerB, DRAFT, 'active');
    const loaded = Object.fromEntries(
      created.variants.map(v => [`${v.size}|${v.colour}`, v.stock]),
    );
    const m = created.variants.find(v => v.size === 'M')!;
    // A buyer order takes 2 of M while the seller is editing.
    await db.execute('UPDATE product_variants SET stock = stock - 2 WHERE id = ?', [m.id]);

    // Untouched in the form: the live value (1) is kept, not reset to 3.
    await repo().saveProduct(
      sellerB,
      { ...DRAFT, title: 'Linen Shirt v2' },
      'active',
      created.id,
      loaded,
    );
    expect(
      (await repo().getProduct(sellerB, created.id))?.variants.find(v => v.size === 'M')?.stock,
    ).toBe(1);

    // Edited from the stale value: refused.
    await expect(
      repo().saveProduct(
        sellerB,
        { ...DRAFT, variants: [{ size: 'M', colour: 'White', stock: 10 }, DRAFT.variants[1]!] },
        'active',
        created.id,
        loaded,
      ),
    ).rejects.toMatchObject({ code: 'stock_changed' });
  });

  it('publishing/unpublishing changes only the status, never stock', async () => {
    const created = await repo().saveProduct(sellerB, DRAFT, 'active');
    const m = created.variants.find(v => v.size === 'M')!;
    await db.execute('UPDATE product_variants SET stock = 0 WHERE id = ?', [m.id]);
    await repo().setStatus(sellerB, created.id, 'draft');
    await repo().setStatus(sellerB, created.id, 'active');
    expect(
      (await repo().getProduct(sellerB, created.id))?.variants.find(v => v.size === 'M')?.stock,
    ).toBe(0);
  });

  it('publishing needs a photo; validation errors come back per field', async () => {
    const draft = await repo().saveProduct(sellerB, { ...DRAFT, images: [] }, 'draft');
    await expect(repo().setStatus(sellerB, draft.id, 'active')).rejects.toMatchObject({
      code: 'invalid',
      errors: { images: 'sellerProduct.errors.publishNeedsImage' },
    });
    await expect(
      repo().saveProduct(sellerB, { ...DRAFT, price: '12.345' }, 'draft'),
    ).rejects.toMatchObject({
      errors: { price: 'sellerProduct.errors.price' },
    });
  });

  it('a published product appears to buyers; archiving hides it', async () => {
    const product = await repo().saveProduct(sellerB, DRAFT, 'active');
    const visible = async () =>
      (
        await db.execute(
          "SELECT 1 FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.id = ? AND p.status = 'active' AND s.status = 'approved'",
          [product.id],
        )
      ).rows.length;
    expect(await visible()).toBe(1);
    await repo().setStatus(sellerB, product.id, 'archived');
    expect(await visible()).toBe(0);
  });
});

describe('isolation: sellers only ever see their own data', () => {
  it("can't list, read, edit, publish or restock another seller's products", async () => {
    const mine = await repo().saveProduct(sellerB, DRAFT, 'draft');
    expect((await repo().listProducts(sellerA)).some(p => p.id === mine.id)).toBe(false);
    expect(await repo().getProduct(sellerA, mine.id)).toBeNull();
    expect(await code(repo().saveProduct(sellerA, DRAFT, 'draft', mine.id))).toBe('not_found');
    expect(await code(repo().setStatus(sellerA, mine.id, 'archived'))).toBe('not_found');
    expect(await code(repo().setStock(sellerA, mine.variants[0]!.id, 999))).toBe('not_found');
    expect((await repo().getProduct(sellerB, mine.id))?.variants[0]?.stock).toBe(3);
  });

  it('buyers and pending applicants are refused, even calling the repository directly', async () => {
    for (const user of [buyer, null]) {
      await expect(repo().listProducts(user)).rejects.toMatchObject({ code: 'not_allowed' });
      await expect(repo().saveProduct(user, DRAFT, 'draft')).rejects.toMatchObject({
        code: 'not_allowed',
      });
      await expect(repo().listReceivedOrders(user)).rejects.toMatchObject({ code: 'not_allowed' });
    }
  });

  it("an order with two sellers' items: each sees only their own lines and share", async () => {
    const theirs = await repo().saveProduct(sellerB, DRAFT, 'active');
    const { rows } = await db.execute(
      "SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.seller_id = 'sel_001' AND p.status = 'active' AND v.stock > 0 LIMIT 1",
    );
    const cart = createCartRepository(async () => db);
    await cart.addItem(buyer, String(rows[0]!.id));
    await cart.addItem(buyer, theirs.variants[0]!.id);
    const address = await createAddressRepository(async () => db).save(buyer, {
      fullName: 'Meera',
      phone: '+919000000003',
      line1: '1 Road',
      city: 'Pune',
      state: 'MH',
      pincode: '411001',
    });
    const order = await createOrderRepository(async () => db).placeOrder(buyer, {
      addressId: address.id,
      idempotencyKey: 'two-sellers',
    });

    const forA = await repo().getReceivedOrder(sellerA, order.id);
    const forB = await repo().getReceivedOrder(sellerB, order.id);
    expect(forA?.items).toHaveLength(1);
    expect(forB?.items.map(i => i.title)).toEqual(['Linen Shirt']);
    expect(forA!.total.amountMinor + forB!.total.amountMinor).toBe(order.subtotal.amountMinor);

    // Shipping: each seller ships their own lines; the order ships when all lines are shipped.
    await repo().markShipped(sellerA, order.id);
    expect(await code(repo().markShipped(sellerA, order.id))).toBe('not_shippable');
    let status = (await db.execute('SELECT status FROM orders WHERE id = ?', [order.id])).rows[0]
      ?.status;
    expect(status).toBe('placed');
    await repo().markShipped(sellerB, order.id);
    status = (await db.execute('SELECT status FROM orders WHERE id = ?', [order.id])).rows[0]
      ?.status;
    expect(status).toBe('shipped');

    // A seller with no lines in an order can't see or ship it.
    const auth = createLocalAuthRepository(async () => db);
    const sellerC = await auth.decideSellerApplication(buyer.id, 'approved'); // their pending application
    expect(await repo().getReceivedOrder(sellerC, order.id)).toBeNull();
    expect(await code(repo().markShipped(sellerC, order.id))).toBe('not_shippable');
  });

  it('dashboard counts only own products, open orders and revenue (paise)', async () => {
    await repo().saveProduct(sellerB, DRAFT, 'draft');
    const dashboard = await repo().getDashboard(sellerB);
    expect(dashboard).toMatchObject({
      storeName: 'Asha Studio',
      products: { active: 0, draft: 1, archived: 0 },
      unitsInStock: 4,
      openOrders: 0,
    });
    expect(dashboard.revenue.amountMinor).toBe(0);
  });
});
