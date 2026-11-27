import type { SqlDatabase } from '@/core/database/types';
import type { User } from '@/features/auth';
import { createSeededDatabase, signInDemo } from '@/test/seededDatabase';

import { OrderError } from '../model/errors';
import { computeTotals, MAX_QUANTITY, SHIPPING_FEE_MINOR } from '../model/pricing';
import type { AddressInput } from '../model/types';
import { createAddressRepository } from './addressRepository';
import { createCartRepository } from './cartRepository';
import { createOrderRepository } from './orderRepository';

let db: SqlDatabase;
let buyer: User;
let seller: User;
const cart = () => createCartRepository(async () => db);
const addresses = () => createAddressRepository(async () => db);
const orders = () => createOrderRepository(async () => db);
const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (error: unknown) => (error instanceof OrderError ? error.code : String(error)),
  );

const HOME: AddressInput = {
  fullName: 'Asha Buyer',
  phone: '+919000000001',
  line1: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
};

/** A visible variant with at least `minStock` units, and its price. */
async function variant(minStock = 3, offset = 0) {
  const { rows } = await db.execute(
    `SELECT v.id, coalesce(v.price_minor, p.price_minor) AS price_minor, v.stock FROM product_variants v
       JOIN products p ON p.id = v.product_id JOIN sellers s ON s.id = p.seller_id
      WHERE p.status = 'active' AND s.status = 'approved' AND v.stock >= ?
      ORDER BY v.id LIMIT 1 OFFSET ?`,
    [minStock, offset],
  );
  return {
    id: String(rows[0]!.id),
    price: Number(rows[0]!.price_minor),
    stock: Number(rows[0]!.stock),
  };
}

async function setStock(variantId: string, stock: number) {
  await db.execute('UPDATE product_variants SET stock = ? WHERE id = ?', [stock, variantId]);
}

beforeEach(async () => {
  db = await createSeededDatabase();
  buyer = (await signInDemo(db, 'buyer')).user;
  seller = (await signInDemo(db, 'seller')).user;
});

describe('cart', () => {
  it('adds, merges quantities and prices with live catalog prices (paise)', async () => {
    const a = await variant(3, 0);
    const b = await variant(3, 1);
    await cart().addItem(buyer, a.id);
    await cart().addItem(buyer, a.id, 2);
    const result = await cart().addItem(buyer, b.id);
    expect(result.lines.map(l => [l.variantId, l.quantity]).sort()).toEqual(
      [
        [a.id, 3],
        [b.id, 1],
      ].sort(),
    );
    expect(result.totals).toEqual(
      computeTotals([
        { unitPriceMinor: a.price, quantity: 3 },
        { unitPriceMinor: b.price, quantity: 1 },
      ]),
    );
    expect(Number.isInteger(result.totals.totalMinor)).toBe(true);
  });

  it('never exceeds stock or the per-line maximum', async () => {
    const a = await variant(1);
    await setStock(a.id, 2);
    await cart().addItem(buyer, a.id, 2);
    expect(await code(cart().addItem(buyer, a.id))).toBe('out_of_stock');
    expect(await code(cart().setQuantity(buyer, a.id, 3))).toBe('out_of_stock');
    expect(await code(cart().setQuantity(buyer, a.id, MAX_QUANTITY + 1))).toBe('quantity_invalid');
    expect(await code(cart().addItem(buyer, a.id, 0))).toBe('quantity_invalid');
    expect((await cart().setQuantity(buyer, a.id, 0)).lines).toEqual([]);
  });

  it('refuses products that are not for sale, and is private per user', async () => {
    const { rows } = await db.execute(
      "SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.status != 'active' LIMIT 1",
    );
    expect(await code(cart().addItem(buyer, String(rows[0]!.id)))).toBe('product_unavailable');
    const a = await variant();
    await cart().addItem(buyer, a.id);
    expect((await cart().getCart(seller)).lines).toEqual([]);
    await expect(cart().getCart(null)).rejects.toMatchObject({ code: 'not_allowed' });
  });

  it('a price change shows up in the cart (only variant + quantity are stored)', async () => {
    const a = await variant();
    await cart().addItem(buyer, a.id);
    await db.execute('UPDATE product_variants SET price_minor = 123_400 WHERE id = ?', [a.id]);
    expect((await cart().getCart(buyer)).totals.subtotalMinor).toBe(123_400);
  });
});

describe('addresses', () => {
  it('validates, saves, makes the first one default, and keeps one default after removal', async () => {
    expect(await code(addresses().save(buyer, { ...HOME, pincode: '012345' }))).toBe(
      'address_invalid',
    );
    const first = await addresses().save(buyer, { ...HOME, line1: '  12   MG Road ' });
    expect(first).toMatchObject({ isDefault: true, line1: '12 MG Road' });
    const second = await addresses().save(buyer, {
      ...HOME,
      line1: '7 Park Street',
      city: 'Kolkata',
    });
    expect(second.isDefault).toBe(false);
    await addresses().setDefault(buyer, second.id);
    expect((await addresses().list(buyer)).map(a => [a.id, a.isDefault])).toEqual([
      [second.id, true],
      [first.id, false],
    ]);
    await addresses().remove(buyer, second.id);
    expect((await addresses().list(buyer)).map(a => a.isDefault)).toEqual([true]);
  });

  it("can't read, edit, default or delete someone else's address", async () => {
    const mine = await addresses().save(buyer, HOME);
    expect(await addresses().list(seller)).toEqual([]);
    expect(await code(addresses().save(seller, HOME, mine.id))).toBe('address_required');
    expect(await code(addresses().setDefault(seller, mine.id))).toBe('address_required');
    await addresses().remove(seller, mine.id);
    expect(await addresses().list(buyer)).toHaveLength(1);
  });
});

describe('placeOrder', () => {
  it('stores exact paise totals, snapshots items + address, takes stock, clears the cart', async () => {
    const a = await variant(3);
    await cart().addItem(buyer, a.id, 2);
    const address = await addresses().save(buyer, HOME);
    const order = await orders().placeOrder(buyer, {
      addressId: address.id,
      idempotencyKey: 'key-00001',
    });

    const expected = computeTotals([{ unitPriceMinor: a.price, quantity: 2 }]);
    expect(order.subtotal.amountMinor).toBe(expected.subtotalMinor);
    expect(order.shipping.amountMinor).toBe(expected.shippingMinor);
    expect(order.total.amountMinor).toBe(expected.totalMinor);
    expect(order.items[0]).toMatchObject({ variantId: a.id, quantity: 2 });
    expect(order.items[0]!.lineTotal.amountMinor).toBe(a.price * 2);
    expect(order.shipTo).toMatchObject({ city: 'Bengaluru', pincode: '560001' });

    const stock = await db.execute('SELECT stock FROM product_variants WHERE id = ?', [a.id]);
    expect(stock.rows[0]?.stock).toBe(a.stock - 2);
    expect((await cart().getCart(buyer)).lines).toEqual([]);

    // History is a snapshot: later price and address edits don't rewrite it.
    await db.execute('UPDATE product_variants SET price_minor = 1 WHERE id = ?', [a.id]);
    await addresses().save(buyer, { ...HOME, city: 'Mysuru' }, address.id);
    const again = await orders().getOrder(buyer, order.id);
    expect(again?.total.amountMinor).toBe(expected.totalMinor);
    expect(again?.shipTo.city).toBe('Bengaluru');
  });

  it('is idempotent: retrying with the same key returns the same order, once', async () => {
    const a = await variant(3);
    await cart().addItem(buyer, a.id);
    const address = await addresses().save(buyer, HOME);
    const input = { addressId: address.id, idempotencyKey: 'key-retry-1' };
    const [first, second] = await Promise.all([
      orders().placeOrder(buyer, input),
      orders().placeOrder(buyer, input),
    ]);
    expect(second.id).toBe(first.id);
    expect(await orders().listOrders(buyer)).toHaveLength(1);
    const stock = await db.execute('SELECT stock FROM product_variants WHERE id = ?', [a.id]);
    expect(stock.rows[0]?.stock).toBe(a.stock - 1);
  });

  it('refuses an empty cart, a foreign address, and stock that ran out (nothing changes)', async () => {
    const address = await addresses().save(buyer, HOME);
    expect(
      await code(
        orders().placeOrder(buyer, { addressId: address.id, idempotencyKey: 'key-empty1' }),
      ),
    ).toBe('cart_empty');

    const a = await variant(2);
    await cart().addItem(buyer, a.id, 2);
    const theirs = await addresses().save(seller, { ...HOME, fullName: 'Ravi' });
    expect(
      await code(
        orders().placeOrder(buyer, { addressId: theirs.id, idempotencyKey: 'key-foreign' }),
      ),
    ).toBe('address_required');

    await setStock(a.id, 1); // someone else bought one meanwhile
    const result = orders().placeOrder(buyer, {
      addressId: address.id,
      idempotencyKey: 'key-short1',
    });
    await expect(result).rejects.toMatchObject({ code: 'out_of_stock', variantIds: [a.id] });
    expect(await orders().listOrders(buyer)).toEqual([]);
    expect((await cart().getCart(buyer)).lines).toHaveLength(1); // cart kept for the user to fix
  });

  it('two buyers racing for the last unit: exactly one order succeeds', async () => {
    const a = await variant(1);
    await setStock(a.id, 1);
    await cart().addItem(buyer, a.id);
    await cart().addItem(seller, a.id);
    const mine = await addresses().save(buyer, HOME);
    const theirs = await addresses().save(seller, HOME);
    const results = await Promise.all([
      code(orders().placeOrder(buyer, { addressId: mine.id, idempotencyKey: 'race-buyer' })),
      code(orders().placeOrder(seller, { addressId: theirs.id, idempotencyKey: 'race-seller' })),
    ]);
    expect(results.sort()).toEqual(['out_of_stock', 'resolved']);
    const stock = await db.execute('SELECT stock FROM product_variants WHERE id = ?', [a.id]);
    expect(stock.rows[0]?.stock).toBe(0);
  });

  it('a price change after the buyer saw the total fails with price_changed (nothing changes)', async () => {
    const a = await variant(3);
    await cart().addItem(buyer, a.id);
    const address = await addresses().save(buyer, HOME);
    const seen = (await cart().getCart(buyer)).totals.totalMinor;
    await db.execute('UPDATE product_variants SET price_minor = ? WHERE id = ?', [
      a.price + 100,
      a.id,
    ]);
    await expect(
      orders().placeOrder(buyer, {
        addressId: address.id,
        idempotencyKey: 'key-price1',
        expectedTotalMinor: seen,
      }),
    ).rejects.toMatchObject({ code: 'price_changed' });
    expect(await orders().listOrders(buyer)).toEqual([]);
    const fresh = (await cart().getCart(buyer)).totals.totalMinor;
    await expect(
      orders().placeOrder(buyer, {
        addressId: address.id,
        idempotencyKey: 'key-price2',
        expectedTotalMinor: fresh,
      }),
    ).resolves.toMatchObject({ status: 'placed' });
  });

  it('only purchased lines leave the bag (a line hidden meanwhile is kept)', async () => {
    const a = await variant(3, 0);
    // A variant of a DIFFERENT product (hiding it must not hide a).
    const other = await db.execute(
      `SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id
        JOIN sellers s ON s.id = p.seller_id
       WHERE p.status = 'active' AND s.status = 'approved' AND v.stock >= 1
         AND v.product_id != (SELECT product_id FROM product_variants WHERE id = ?) LIMIT 1`,
      [a.id],
    );
    const b = { id: String(other.rows[0]!.id) };
    await cart().addItem(buyer, a.id);
    await cart().addItem(buyer, b.id);
    await db.execute(
      "UPDATE products SET status = 'draft' WHERE id = (SELECT product_id FROM product_variants WHERE id = ?)",
      [b.id],
    );
    const address = await addresses().save(buyer, HOME);
    await orders().placeOrder(buyer, { addressId: address.id, idempotencyKey: 'key-hidden' });
    const { rows } = await db.execute('SELECT variant_id FROM cart_items WHERE user_id = ?', [
      buyer.id,
    ]);
    expect(rows.map(r => r.variant_id)).toEqual([b.id]);
  });

  it('charges shipping below the threshold, in paise', async () => {
    const a = await variant(1);
    await db.execute('UPDATE product_variants SET price_minor = 49_900 WHERE id = ?', [a.id]);
    await cart().addItem(buyer, a.id);
    const address = await addresses().save(buyer, HOME);
    const order = await orders().placeOrder(buyer, {
      addressId: address.id,
      idempotencyKey: 'key-ship1',
    });
    expect([
      order.subtotal.amountMinor,
      order.shipping.amountMinor,
      order.total.amountMinor,
    ]).toEqual([49_900, SHIPPING_FEE_MINOR, 49_900 + SHIPPING_FEE_MINOR]);
  });

  it("orders are private: someone else's order id is not found", async () => {
    const a = await variant();
    await cart().addItem(buyer, a.id);
    const address = await addresses().save(buyer, HOME);
    const order = await orders().placeOrder(buyer, {
      addressId: address.id,
      idempotencyKey: 'key-priv1',
    });
    await expect(orders().getOrder(seller, order.id)).resolves.toBeNull();
    expect(await orders().listOrders(seller)).toEqual([]);
    expect((await orders().listOrders(buyer))[0]).toMatchObject({ id: order.id, itemCount: 1 });
  });

  it('rejects malformed idempotency keys and signed-out callers', async () => {
    expect(
      await code(
        orders().placeOrder(buyer, { addressId: 'x', idempotencyKey: "'; DROP TABLE orders" }),
      ),
    ).toBe('checkout_unavailable');
    await expect(orders().listOrders(null)).rejects.toMatchObject({ code: 'not_allowed' });
  });
});
