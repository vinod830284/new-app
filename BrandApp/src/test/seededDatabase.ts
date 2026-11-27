import { runMigrations } from '@/core/database/migrate';
import { migrations } from '@/core/database/migrations';
import type { SqlDatabase } from '@/core/database/types';
import { seedDemoAccounts } from '@/features/auth/data/demoAccounts';
import { createLocalAuthRepository } from '@/features/auth/data/localAuthRepository';
import type { AuthResult } from '@/features/auth/model/types';
import { seedCatalog } from '@/features/catalog/data/catalogSeed';

import { createTestDatabase } from './sqlJsDatabase';

/** Fresh in-memory database with every migration and seed applied, exactly like a first launch. */
export async function createSeededDatabase(): Promise<SqlDatabase> {
  const db = await createTestDatabase();
  await runMigrations(db, migrations);
  await seedCatalog(db);
  await seedDemoAccounts(db);
  return db;
}

export const DEMO = {
  buyer: { phone: '+919000000001', id: 'usr_demo_buyer' },
  seller: { phone: '+919000000002', id: 'usr_demo_seller' },
  pending: { phone: '+919000000003', id: 'usr_demo_pending' },
} as const;

/** Signs a demo (existing) number in through the real OTP flow. */
export async function signInDemo(
  db: SqlDatabase,
  who: keyof typeof DEMO,
  now?: () => Date,
): Promise<AuthResult> {
  const repo = createLocalAuthRepository(async () => db, { exposeCode: true, now });
  const challenge = await repo.requestOtp({ phone: DEMO[who].phone });
  const result = await repo.verifyOtp({
    challengeId: challenge.challengeId,
    code: challenge.devCode!,
  });
  if (result.status !== 'signed_in') throw new Error(`${who} should be an existing account`);
  return { user: result.user, tokens: result.tokens };
}
