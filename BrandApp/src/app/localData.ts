import { getDatabase } from '@/core/database/database';
import { createLogger } from '@/core/monitoring/logger';
import { reconcileAppLock } from '@/core/security/appLock/reconcileAppLock';
import { clearKeychainOnFreshInstall } from '@/core/storage/installGuard';
import { purgeExpiredSessions, seedDemoAccounts } from '@/features/auth';
import { seedCatalog } from '@/features/catalog';

/**
 * Opens + migrates the encrypted database and loads dummy data. Lives in app/ because
 * it composes core (database) with features (seeders) — core must not import features.
 */
const log = createLogger('local-data');

export async function prepareLocalData(): Promise<true> {
  // Leftovers from a previous install must be gone BEFORE the Keychain decides on the lock.
  await clearKeychainOnFreshInstall();
  // Before any UI renders: the Keychain decides whether the app starts locked.
  await reconcileAppLock();
  const db = await getDatabase();
  if (await seedCatalog(db)) {
    log.info('Catalog seed loaded');
  }
  // After the catalog: demo sellers link to catalog seller rows. Development builds ONLY:
  // the demo passwords are public, so release builds must never contain these accounts.
  if (__DEV__ && (await seedDemoAccounts(db))) {
    log.info('Demo accounts loaded');
  }
  // Housekeeping: never blocks startup.
  purgeExpiredSessions().catch(error => log.warn('Session purge failed', { error: String(error) }));
  return true;
}
