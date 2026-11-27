import { AuthError } from '@/features/auth';
import type { User } from '@/features/auth';
import type { SqlDatabase } from '@/core/database/types';
import { createSeededDatabase } from '@/test/seededDatabase';

import {
  createLocalRecentlyViewedRepository,
  MAX_RECENTLY_VIEWED,
} from './localRecentlyViewedRepository';

const user = (id: string): User => ({ id, permissions: ['wishlist:use'] } as unknown as User);

describe('local recently-viewed repository', () => {
  let db: SqlDatabase;
  let productIds: string[];
  let clock = Date.parse('2026-11-25T10:00:00Z');
  const repo = () =>
    createLocalRecentlyViewedRepository(
      async () => db,
      () => new Date(clock),
    );

  beforeEach(async () => {
    db = await createSeededDatabase();
    for (const id of ['usr_a', 'usr_b']) {
      await db.execute(
        "INSERT INTO users (id, phone, display_name, created_at) VALUES (?, ?, 'T', '2026-01-01T00:00:00Z')",
        [id, `+91${id}`],
      );
    }
    const { rows } = await db.execute(
      `SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id
        WHERE p.status = 'active' AND s.status = 'approved' ORDER BY p.id LIMIT 25`,
    );
    productIds = rows.map(r => String(r.id));
  });

  it('records newest first, is idempotent and keeps at most 20', async () => {
    const r = repo();
    await r.record(user('usr_a'), productIds.slice(0, 25));
    const list = await r.list(user('usr_a'));
    expect(list).toHaveLength(MAX_RECENTLY_VIEWED);
    expect(list).toEqual(productIds.slice(0, MAX_RECENTLY_VIEWED));
    await r.record(user('usr_a'), productIds.slice(0, 3));
    expect(await r.list(user('usr_a'))).toEqual(list);
  });

  it('does not move an older view in front of a newer one', async () => {
    const r = repo();
    const [a, b] = productIds as [string, string];
    await r.record(user('usr_a'), [a]);
    clock += 60_000;
    await r.record(user('usr_a'), [b]);
    clock -= 120_000; // an old signed-out view is uploaded late
    await r.record(user('usr_a'), [a]);
    expect(await r.list(user('usr_a'))).toEqual([b, a]);
  });

  it('scopes every list to its user, skips hidden products and needs a signed-in user', async () => {
    const r = repo();
    await r.record(user('usr_a'), [productIds[0]!]);
    expect(await r.list(user('usr_b'))).toEqual([]);
    const { rows } = await db.execute("SELECT id FROM products WHERE status != 'active' LIMIT 1");
    await r.record(user('usr_a'), [String(rows[0]?.id), 'prd_unknown']);
    expect(await r.list(user('usr_a'))).toEqual([productIds[0]]);
    await expect(r.list(null)).rejects.toBeInstanceOf(AuthError);
    await expect(r.record(null, ['x'])).rejects.toBeInstanceOf(AuthError);
  });
});
