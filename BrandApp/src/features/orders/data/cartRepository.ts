import { z } from 'zod';

import type { SqlDatabase, SqlExecutor } from '@/core/database/types';
import { assertCan, type User } from '@/features/auth';
import { currencyCodeSchema, DEFAULT_CURRENCY, money } from '@/shared/utils/money';

import { OrderError } from '../model/errors';
import { computeTotals, MAX_QUANTITY } from '../model/pricing';
import type { Cart, CartLine } from '../model/types';

/**
 * The bag, per user, on the encrypted database (stand-in for the backend's cart API).
 * Every method checks `cart:use` and is scoped to the caller. Prices and stock are read live from
 * the catalog: the cart stores only variant + quantity, so a price change can't be bypassed.
 */
export const MAX_CART_LINES = 50;

const VISIBLE = "p.status = 'active' AND s.status = 'approved'";

const lineRow = z.object({
  variant_id: z.string(),
  product_id: z.string(),
  title: z.string(),
  seller_id: z.string(),
  seller_name: z.string(),
  size: z.string(),
  colour: z.string(),
  thumbnail_url: z.string().nullable(),
  price_minor: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  quantity: z.number().int().positive(),
  stock: z.number().int().nonnegative(),
});

/** Cart lines for a user, live prices and stock; products no longer for sale are left out. */
export async function readCartLines(db: SqlExecutor, userId: string): Promise<CartLine[]> {
  const { rows } = await db.execute(
    `SELECT c.variant_id, p.id AS product_id, p.title, s.id AS seller_id, s.display_name AS seller_name,
            v.size, v.colour, coalesce(v.price_minor, p.price_minor) AS price_minor, p.currency, c.quantity, v.stock,
            (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY position LIMIT 1) AS thumbnail_url
       FROM cart_items c
       JOIN product_variants v ON v.id = c.variant_id
       JOIN products p ON p.id = v.product_id
       JOIN sellers s ON s.id = p.seller_id
      WHERE c.user_id = ? AND ${VISIBLE}
      ORDER BY c.added_at DESC, c.variant_id`,
    [userId],
  );
  return rows.map(row => {
    const r = lineRow.parse(row);
    return {
      variantId: r.variant_id,
      productId: r.product_id,
      title: r.title,
      sellerId: r.seller_id,
      sellerName: r.seller_name,
      size: r.size,
      colour: r.colour,
      thumbnailUrl: r.thumbnail_url,
      unitPrice: money(r.price_minor, r.currency),
      quantity: r.quantity,
      stock: r.stock,
    };
  });
}

export function toCart(lines: CartLine[]): Cart {
  return {
    lines,
    totals: computeTotals(
      lines.map(line => ({ unitPriceMinor: line.unitPrice.amountMinor, quantity: line.quantity })),
    ),
    currency: lines[0]?.unitPrice.currency ?? DEFAULT_CURRENCY,
  };
}

const stockRow = z.object({ stock: z.number().int().nonnegative() });

export function createCartRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => Date = () => new Date(),
) {
  async function availableStock(db: SqlExecutor, variantId: string): Promise<number> {
    const { rows } = await db.execute(
      `SELECT v.stock FROM product_variants v
         JOIN products p ON p.id = v.product_id JOIN sellers s ON s.id = p.seller_id
        WHERE v.id = ? AND ${VISIBLE}`,
      [variantId],
    );
    if (!rows[0]) throw new OrderError('product_unavailable');
    return stockRow.parse(rows[0]).stock;
  }

  return {
    async getCart(user: User | null): Promise<Cart> {
      assertCan(user, 'cart:use');
      return toCart(await readCartLines(await getDb(), user.id));
    },

    /** Adds `quantity` (default 1) of a variant; the line total may not exceed stock or MAX_QUANTITY. */
    async addItem(user: User | null, variantId: string, quantity = 1): Promise<Cart> {
      assertCan(user, 'cart:use');
      if (!Number.isInteger(quantity) || quantity < 1) throw new OrderError('quantity_invalid');
      const db = await getDb();
      await db.transaction(async tx => {
        const stock = await availableStock(tx, variantId);
        const { rows } = await tx.execute(
          'SELECT quantity FROM cart_items WHERE user_id = ? AND variant_id = ?',
          [user.id, variantId],
        );
        const current = Number(rows[0]?.quantity ?? 0);
        if (!rows[0]) {
          const count = await tx.execute('SELECT count(*) AS n FROM cart_items WHERE user_id = ?', [
            user.id,
          ]);
          if (Number(count.rows[0]?.n ?? 0) >= MAX_CART_LINES) throw new OrderError('cart_full');
        }
        const next = current + quantity;
        if (next > MAX_QUANTITY) throw new OrderError('quantity_invalid');
        if (next > stock) throw new OrderError('out_of_stock', [variantId]);
        await tx.execute(
          `INSERT INTO cart_items (user_id, variant_id, quantity, added_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (user_id, variant_id) DO UPDATE SET quantity = excluded.quantity`,
          [user.id, variantId, next, now().toISOString()],
        );
      });
      return toCart(await readCartLines(db, user.id));
    },

    /** 0 removes the line. */
    async setQuantity(user: User | null, variantId: string, quantity: number): Promise<Cart> {
      assertCan(user, 'cart:use');
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
        throw new OrderError('quantity_invalid');
      }
      const db = await getDb();
      if (quantity === 0) {
        await db.execute('DELETE FROM cart_items WHERE user_id = ? AND variant_id = ?', [
          user.id,
          variantId,
        ]);
      } else {
        if (quantity > (await availableStock(db, variantId))) {
          throw new OrderError('out_of_stock', [variantId]);
        }
        await db.execute(
          'UPDATE cart_items SET quantity = ? WHERE user_id = ? AND variant_id = ?',
          [quantity, user.id, variantId],
        );
      }
      return toCart(await readCartLines(db, user.id));
    },
  };
}

/** The local "server" (takes the user explicitly); clients use the CartRepository contract. */
export type LocalCartBackend = ReturnType<typeof createCartRepository>;
