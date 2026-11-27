import type { SqlDatabase } from '@/core/database/types';

/**
 * Demo accounts for the dummy-data phase. DEVELOPMENT BUILDS ONLY (see app/localData.ts).
 * Sign in with the number; the code is shown on screen in development (no SMS without a backend).
 *   +91 90000 00001 – buyer
 *   +91 90000 00002 – approved seller (owns "Indigo Threads", sel_001)
 *   +91 90000 00003 – seller application pending ("Pending Looms", sel_005)
 */
export const DEMO_ACCOUNTS_SEED_VERSION = '2';
const META_KEY = 'seed.demo-accounts';
const CREATED_AT = '2026-10-01T00:00:00.000Z';

export const DEMO_ACCOUNTS = [
  { id: 'usr_demo_buyer', phone: '+919000000001', displayName: 'Asha Buyer', sellerId: null },
  {
    id: 'usr_demo_seller',
    phone: '+919000000002',
    displayName: 'Ravi Seller',
    sellerId: 'sel_001',
  },
  {
    id: 'usr_demo_pending',
    phone: '+919000000003',
    displayName: 'Meera Pending',
    sellerId: 'sel_005',
  },
] as const;

export async function seedDemoAccounts(db: SqlDatabase): Promise<boolean> {
  const { rows } = await db.execute('SELECT value FROM app_meta WHERE key = ?', [META_KEY]);
  if (rows[0]?.value === DEMO_ACCOUNTS_SEED_VERSION) {
    return false;
  }
  await db.transaction(async tx => {
    for (const account of DEMO_ACCOUNTS) {
      // Accounts from seed v1 (email era) exist without a phone: give them theirs.
      await tx.execute(
        `INSERT INTO users (id, phone, display_name, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET phone = excluded.phone`,
        [account.id, account.phone, account.displayName, CREATED_AT],
      );
      if (account.sellerId) {
        await tx.execute('UPDATE sellers SET user_id = ? WHERE id = ? AND user_id IS NULL', [
          account.id,
          account.sellerId,
        ]);
      }
    }
    await tx.execute('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [
      META_KEY,
      DEMO_ACCOUNTS_SEED_VERSION,
    ]);
  });
  return true;
}
