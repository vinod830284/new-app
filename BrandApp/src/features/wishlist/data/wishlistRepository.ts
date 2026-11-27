import { z } from 'zod';

import type { SqlDatabase } from '@/core/database/types';
import { AppError } from '@/core/errors/AppError';
import { assertCan, type User } from '@/features/auth';

/**
 * Per-user saved products. Every method takes the current user and checks `wishlist:use`
 * itself, and every query is scoped to that user's id: one user can never read or change
 * another user's wishlist, whatever the UI does.
 *
 * Only ids are stored here; product data comes from the catalog (`getSummaries`), so the
 * catalog's visibility rule also applies to saved items.
 */
export const MAX_WISHLIST_ITEMS = 500;

const idRow = z.object({ product_id: z.string() });

export function createWishlistRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => Date = () => new Date(),
) {
  return {
    /** Newest first. */
    async listProductIds(user: User | null): Promise<string[]> {
      assertCan(user, 'wishlist:use');
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT product_id FROM wishlist_items WHERE user_id = ?
          ORDER BY created_at DESC, product_id DESC LIMIT ?`,
        [user.id, MAX_WISHLIST_ITEMS],
      );
      return rows.map(row => idRow.parse(row).product_id);
    },

    /** Idempotent. Only products a buyer can currently see may be saved. */
    async add(user: User | null, productId: string): Promise<void> {
      assertCan(user, 'wishlist:use');
      const db = await getDb();
      const visible = await db.execute(
        `SELECT 1 AS ok FROM products p JOIN sellers s ON s.id = p.seller_id
          WHERE p.id = ? AND p.status = 'active' AND s.status = 'approved'`,
        [productId],
      );
      if (visible.rows.length === 0) {
        throw new AppError('not_found', 'Product is not available');
      }
      const count = await db.execute('SELECT count(*) AS n FROM wishlist_items WHERE user_id = ?', [
        user.id,
      ]);
      const n = z
        .number()
        .int()
        .parse(count.rows[0]?.n ?? 0);
      if (n >= MAX_WISHLIST_ITEMS) {
        throw new AppError('validation', 'Wishlist is full');
      }
      await db.execute(
        'INSERT OR IGNORE INTO wishlist_items (user_id, product_id, created_at) VALUES (?, ?, ?)',
        [user.id, productId, now().toISOString()],
      );
    },

    /** Idempotent. */
    async remove(user: User | null, productId: string): Promise<void> {
      assertCan(user, 'wishlist:use');
      const db = await getDb();
      await db.execute('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?', [
        user.id,
        productId,
      ]);
    },
  };
}

/** The local "server"; clients use the WishlistRepository contract. */
export type LocalWishlistBackend = ReturnType<typeof createWishlistRepository>;
