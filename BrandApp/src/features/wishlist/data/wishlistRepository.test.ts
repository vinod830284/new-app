import type { SqlDatabase } from '@/core/database/types';
import { createSeededDatabase, signInDemo } from '@/test/seededDatabase';

import { createWishlistRepository, MAX_WISHLIST_ITEMS } from './wishlistRepository';

let db: SqlDatabase;
let clock = 0;
const repo = createWishlistRepository(
  async () => db,
  () => new Date(Date.UTC(2026, 0, 1) + clock++ * 1000),
);

async function visibleIds(n: number): Promise<string[]> {
  const { rows } = await db.execute(
    `SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id
      WHERE p.status = 'active' AND s.status = 'approved' ORDER BY p.id LIMIT ?`,
    [n],
  );
  return rows.map(r => String(r.id));
}

beforeEach(async () => {
  db = await createSeededDatabase();
});

describe('wishlistRepository', () => {
  it('saves, lists newest first and removes, idempotently', async () => {
    const { user } = await signInDemo(db, 'buyer');
    const [a, b] = await visibleIds(2);
    await repo.add(user, a!);
    await repo.add(user, b!);
    await repo.add(user, a!); // already saved: no duplicate, keeps original position
    expect(await repo.listProductIds(user)).toEqual([b, a]);
    await repo.remove(user, b!);
    await repo.remove(user, b!);
    expect(await repo.listProductIds(user)).toEqual([a]);
  });

  it('keeps each user’s wishlist private', async () => {
    const buyer = (await signInDemo(db, 'buyer')).user;
    const seller = (await signInDemo(db, 'seller')).user;
    const [a] = await visibleIds(1);
    await repo.add(buyer, a!);
    expect(await repo.listProductIds(seller)).toEqual([]);
    await repo.remove(seller, a!); // cannot delete someone else's row
    expect(await repo.listProductIds(buyer)).toEqual([a]);
  });

  it('requires a signed-in user', async () => {
    await expect(repo.listProductIds(null)).rejects.toMatchObject({ code: 'not_allowed' });
    await expect(repo.add(null, 'prd_0001')).rejects.toMatchObject({ code: 'not_allowed' });
    await expect(repo.remove(null, 'prd_0001')).rejects.toMatchObject({ code: 'not_allowed' });
  });

  it('refuses products a buyer cannot see', async () => {
    const { user } = await signInDemo(db, 'buyer');
    const { rows } = await db.execute(
      "SELECT id FROM products WHERE status != 'active' OR seller_id = 'sel_005' LIMIT 1",
    );
    await expect(repo.add(user, String(rows[0]?.id))).rejects.toMatchObject({ kind: 'not_found' });
    await expect(repo.add(user, "x' OR '1'='1")).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('caps the number of saved items', async () => {
    const { user } = await signInDemo(db, 'buyer');
    const [a] = await visibleIds(1);
    for (let i = 0; i < MAX_WISHLIST_ITEMS; i++) {
      await db.execute(
        "INSERT INTO products (id, seller_id, category_id, title, description, price_minor, currency, status, created_at, updated_at) SELECT ?, seller_id, category_id, title, description, price_minor, currency, 'archived', created_at, updated_at FROM products WHERE id = ?",
        [`tmp_${i}`, a!],
      );
      await db.execute(
        'INSERT INTO wishlist_items (user_id, product_id, created_at) VALUES (?, ?, ?)',
        [user.id, `tmp_${i}`, '2025-01-01T00:00:00.000Z'],
      );
    }
    await expect(repo.add(user, a!)).rejects.toMatchObject({ kind: 'validation' });
  });

  it('is cleaned up when the product is deleted', async () => {
    const { user } = await signInDemo(db, 'buyer');
    const [a] = await visibleIds(1);
    await repo.add(user, a!);
    await db.execute('DELETE FROM products WHERE id = ?', [a!]);
    expect(await repo.listProductIds(user)).toEqual([]);
  });
});
