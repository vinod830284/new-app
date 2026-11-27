import { z } from 'zod';

import type { SqlDatabase, SqlExecutor } from '@/core/database/types';
import { assertCan, type User } from '@/features/auth';
import { newId } from '@/core/crypto/ids';
import { currencyCodeSchema, money } from '@/shared/utils/money';

import { OrderError } from '../model/errors';
import { computeTotals, lineTotalMinor } from '../model/pricing';
import type { Order, OrderSummary } from '../model/types';
import { readCartLines } from './cartRepository';

/**
 * Orders (stand-in for the backend's order service). `placeOrder` is the money-critical path and runs
 * in ONE transaction: anything that fails rolls everything back (no order without stock taken, no
 * stock taken without an order, cart cleared only with a placed order).
 */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;

/** Validated (not coerced): a NULL column must never become the text "null" in an order. */
const shipToRow = z.object({
  full_name: z.string().min(1),
  phone: z.string().min(1),
  line1: z.string().min(1),
  line2: z.string().nullable(),
  city: z.string().min(1),
  state: z.string().min(1),
  pincode: z.string().length(6),
});

const orderRow = z.object({
  id: z.string(),
  status: z.enum(['placed', 'shipped', 'delivered', 'cancelled']),
  payment_method: z.literal('cod'),
  currency: currencyCodeSchema,
  subtotal_minor: z.number().int().nonnegative(),
  shipping_minor: z.number().int().nonnegative(),
  total_minor: z.number().int().nonnegative(),
  ship_name: z.string(),
  ship_phone: z.string(),
  ship_line1: z.string(),
  ship_line2: z.string().nullable(),
  ship_city: z.string(),
  ship_state: z.string(),
  ship_pincode: z.string(),
  placed_at: z.string(),
});

const itemRow = z.object({
  variant_id: z.string(),
  product_id: z.string(),
  title: z.string(),
  seller_name: z.string(),
  size: z.string(),
  colour: z.string(),
  unit_price_minor: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
  line_total_minor: z.number().int().nonnegative(),
});

const summaryRow = z.object({
  id: z.string(),
  status: orderRow.shape.status,
  placed_at: z.string(),
  total_minor: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  item_count: z.number().int().nonnegative(),
  first_title: z.string(),
});

async function readOrder(db: SqlExecutor, userId: string, orderId: string): Promise<Order | null> {
  const { rows } = await db.execute('SELECT * FROM orders WHERE id = ? AND user_id = ?', [
    orderId,
    userId,
  ]);
  if (!rows[0]) return null;
  const o = orderRow.parse(rows[0]);
  const items = await db.execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY rowid', [
    orderId,
  ]);
  return {
    id: o.id,
    status: o.status,
    paymentMethod: o.payment_method,
    placedAt: o.placed_at,
    items: items.rows.map(row => {
      const i = itemRow.parse(row);
      return {
        variantId: i.variant_id,
        productId: i.product_id,
        title: i.title,
        sellerName: i.seller_name,
        size: i.size,
        colour: i.colour,
        unitPrice: money(i.unit_price_minor, o.currency),
        quantity: i.quantity,
        lineTotal: money(i.line_total_minor, o.currency),
      };
    }),
    subtotal: money(o.subtotal_minor, o.currency),
    shipping: money(o.shipping_minor, o.currency),
    total: money(o.total_minor, o.currency),
    shipTo: {
      fullName: o.ship_name,
      phone: o.ship_phone,
      line1: o.ship_line1,
      ...(o.ship_line2 ? { line2: o.ship_line2 } : {}),
      city: o.ship_city,
      state: o.ship_state,
      pincode: o.ship_pincode,
    },
  };
}

export function createOrderRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => Date = () => new Date(),
) {
  return {
    /**
     * Places the caller's cart as one order. Idempotent per `idempotencyKey` (retries return the same
     * order). Prices and stock are re-read here; the client's view of the cart is never trusted.
     */
    async placeOrder(
      user: User | null,
      input: { addressId: string; idempotencyKey: string; expectedTotalMinor?: number },
    ): Promise<Order> {
      assertCan(user, 'cart:use');
      if (!IDEMPOTENCY_KEY.test(input.idempotencyKey)) throw new OrderError('checkout_unavailable');
      const db = await getDb();
      const orderId = await db.transaction(async tx => {
        const existing = await tx.execute(
          'SELECT id FROM orders WHERE user_id = ? AND idempotency_key = ?',
          [user.id, input.idempotencyKey],
        );
        if (existing.rows[0]) return String(existing.rows[0].id);

        const address = await tx.execute(
          'SELECT full_name, phone, line1, line2, city, state, pincode FROM addresses WHERE id = ? AND user_id = ?',
          [input.addressId, user.id],
        );
        if (!address.rows[0]) throw new OrderError('address_required');
        const shipTo = shipToRow.parse(address.rows[0]);

        const lines = await readCartLines(tx, user.id);
        if (lines.length === 0) throw new OrderError('cart_empty');
        const short = lines.filter(line => line.stock < line.quantity).map(line => line.variantId);
        if (short.length) throw new OrderError('out_of_stock', short);

        const totals = computeTotals(
          lines.map(line => ({
            unitPriceMinor: line.unitPrice.amountMinor,
            quantity: line.quantity,
          })),
        );
        // The buyer agreed to a total; never charge a different one (a price changed meanwhile).
        if (
          input.expectedTotalMinor !== undefined &&
          input.expectedTotalMinor !== totals.totalMinor
        ) {
          throw new OrderError('price_changed');
        }
        const id = newId('ord');
        await tx.execute(
          `INSERT INTO orders (id, user_id, idempotency_key, status, payment_method, currency,
             subtotal_minor, shipping_minor, total_minor,
             ship_name, ship_phone, ship_line1, ship_line2, ship_city, ship_state, ship_pincode, placed_at)
           VALUES (?, ?, ?, 'placed', 'cod', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            user.id,
            input.idempotencyKey,
            lines[0]!.unitPrice.currency,
            totals.subtotalMinor,
            totals.shippingMinor,
            totals.totalMinor,
            shipTo.full_name,
            shipTo.phone,
            shipTo.line1,
            shipTo.line2,
            shipTo.city,
            shipTo.state,
            shipTo.pincode,
            now().toISOString(),
          ],
        );
        for (const line of lines) {
          // Conditional decrement: if another order took the stock meanwhile, this fails and the
          // whole transaction rolls back.
          const taken = await tx.execute(
            'UPDATE product_variants SET stock = stock - ? WHERE id = ? AND stock >= ?',
            [line.quantity, line.variantId, line.quantity],
          );
          if (taken.rowsAffected !== 1) throw new OrderError('out_of_stock', [line.variantId]);
          await tx.execute(
            `INSERT INTO order_items (order_id, variant_id, product_id, title, seller_id, seller_name,
               size, colour, unit_price_minor, quantity, line_total_minor)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              line.variantId,
              line.productId,
              line.title,
              line.sellerId,
              line.sellerName,
              line.size,
              line.colour,
              line.unitPrice.amountMinor,
              line.quantity,
              lineTotalMinor({
                unitPriceMinor: line.unitPrice.amountMinor,
                quantity: line.quantity,
              }),
            ],
          );
        }
        // Remove only what was bought: lines hidden meanwhile (unpublished products) stay visible
        // to support, not silently deleted.
        await tx.execute(
          `DELETE FROM cart_items WHERE user_id = ? AND variant_id IN (${lines
            .map(() => '?')
            .join(', ')})`,
          [user.id, ...lines.map(line => line.variantId)],
        );
        return id;
      });
      const order = await readOrder(db, user.id, orderId);
      if (!order) throw new OrderError('checkout_unavailable');
      return order;
    },

    /** Newest first. */
    async listOrders(user: User | null): Promise<OrderSummary[]> {
      assertCan(user, 'orders:view');
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT o.id, o.status, o.placed_at, o.total_minor, o.currency,
                (SELECT sum(quantity) FROM order_items WHERE order_id = o.id) AS item_count,
                (SELECT title FROM order_items WHERE order_id = o.id ORDER BY rowid LIMIT 1) AS first_title
           FROM orders o WHERE o.user_id = ? ORDER BY o.placed_at DESC, o.id DESC LIMIT 100`,
        [user.id],
      );
      return rows.map(row => {
        const r = summaryRow.parse(row);
        return {
          id: r.id,
          status: r.status,
          placedAt: r.placed_at,
          total: money(r.total_minor, r.currency),
          itemCount: r.item_count,
          firstItemTitle: r.first_title,
        };
      });
    },

    /** Only the caller's own orders; anyone else's id is "not found". */
    async getOrder(user: User | null, orderId: string): Promise<Order | null> {
      assertCan(user, 'orders:view');
      return readOrder(await getDb(), user.id, orderId);
    },
  };
}

/** The local "server"; clients use the OrderRepository contract. */
export type LocalOrderBackend = ReturnType<typeof createOrderRepository>;
