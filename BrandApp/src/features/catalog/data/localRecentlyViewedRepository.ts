import { z } from 'zod';

import type { SqlDatabase } from '@/core/database/types';
import { assertCan, type User } from '@/features/auth';

export const MAX_RECENTLY_VIEWED = 20;

const idRow = z.object({ product_id: z.string() });

/**
 * Local stand-in for the server's recently-viewed list: per user, newest first, max 20, only products
 * a buyer can currently see. Every query is scoped to the user; `record` is idempotent and never
 * moves a product back in time (so uploading old signed-out views cannot bury newer ones).
 */
export function createLocalRecentlyViewedRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => Date = () => new Date(),
) {
  return {
    async list(user: User | null): Promise<string[]> {
      assertCan(user, 'wishlist:use');
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT r.product_id FROM recently_viewed r
           JOIN products p ON p.id = r.product_id JOIN sellers s ON s.id = p.seller_id
          WHERE r.user_id = ? AND p.status = 'active' AND s.status = 'approved'
          ORDER BY r.viewed_at DESC, r.product_id DESC LIMIT ?`,
        [user.id, MAX_RECENTLY_VIEWED],
      );
      return rows.map(row => idRow.parse(row).product_id);
    },

    async record(user: User | null, productIds: readonly string[]): Promise<void> {
      assertCan(user, 'wishlist:use');
      const ids = [...new Set(productIds)].slice(0, MAX_RECENTLY_VIEWED);
      if (ids.length === 0) return;
      const db = await getDb();
      const base = now().getTime();
      // Newest first: the first id gets the latest timestamp (1 ms apart keeps the order).
      for (const [index, id] of ids.entries()) {
        const viewedAt = new Date(base - index).toISOString();
        await db.execute(
          `INSERT INTO recently_viewed (user_id, product_id, viewed_at)
           SELECT ?, p.id, ? FROM products p JOIN sellers s ON s.id = p.seller_id
            WHERE p.id = ? AND p.status = 'active' AND s.status = 'approved'
           ON CONFLICT (user_id, product_id) DO UPDATE SET viewed_at = max(viewed_at, excluded.viewed_at)`,
          [user.id, viewedAt, id],
        );
      }
      await db.execute(
        `DELETE FROM recently_viewed WHERE user_id = ? AND product_id NOT IN (
           SELECT product_id FROM recently_viewed WHERE user_id = ?
            ORDER BY viewed_at DESC, product_id DESC LIMIT ?)`,
        [user.id, user.id, MAX_RECENTLY_VIEWED],
      );
    },
  };
}
