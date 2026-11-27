import { createLogger } from '@/core/monitoring/logger';
import { clearKeychainOnFreshInstall } from '@/core/storage/installGuard';
import { secureStorage } from '@/core/storage/secureStorage';

import { runMigrations } from './migrate';
import { migrations } from './migrations';
import { openEncryptedDatabase, type OpenedDatabase } from './opSqliteDriver';
import type { SqlDatabase } from './types';

/**
 * The app's single encrypted database.
 *
 * Open sequence: key from Keychain/Keystore → open with SQLCipher → verify the key
 * (a wrong key fails on first read) → enable foreign keys → migrate.
 *
 * Recovery is deliberately narrow: the database is deleted and rebuilt ONLY when the key
 * was just generated (the previous one is gone) AND SQLite reports SQLITE_NOTADB. Any other
 * failure (busy, I/O, disk full, or an existing key that doesn't open the file, which means
 * corruption or tampering) is surfaced, never "fixed" by deleting data.
 */
const log = createLogger('database');
const DATABASE_NAME = 'app.db';
const SQLITE_NOTADB = 26;

function sqliteCode(error: unknown): number | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'number' ? code : undefined;
}

let opened: OpenedDatabase | null = null;
let opening: Promise<SqlDatabase> | null = null;

async function verifyAndPrepare(db: SqlDatabase): Promise<void> {
  // With SQLCipher, the first read is where a wrong key surfaces ("file is not a database").
  await db.execute('SELECT count(*) AS n FROM sqlite_master');
  const cipher = await db.execute('PRAGMA cipher_version');
  if (!cipher.rows[0]) {
    throw new Error('SQLCipher is not active on this connection');
  }
  await db.execute('PRAGMA foreign_keys = ON');
}

async function openAndMigrate(): Promise<SqlDatabase> {
  await clearKeychainOnFreshInstall();
  const { key, created } = await secureStorage.getOrCreateDatabaseKey();

  let candidate = openEncryptedDatabase(DATABASE_NAME, key);
  try {
    await verifyAndPrepare(candidate.db);
  } catch (error) {
    const code = sqliteCode(error);
    if (!(created && code === SQLITE_NOTADB)) {
      log.error('Encrypted database could not be opened', error, { keyCreated: created, code });
      await candidate.db.close().catch(() => undefined);
      throw error;
    }
    // The key is new, so the existing file was encrypted with a key that no longer exists.
    log.error('Database key was lost; recreating local database', error, { code });
    candidate.destroy();
    candidate = openEncryptedDatabase(DATABASE_NAME, key);
    await verifyAndPrepare(candidate.db);
  }

  const applied = await runMigrations(candidate.db, migrations);
  if (applied.length) {
    log.info('Database migrated', { applied: applied.join(',') });
  }
  opened = candidate;
  return candidate.db;
}

/** Opens (once) and returns the migrated, encrypted database. Concurrent callers share one open. */
export function getDatabase(): Promise<SqlDatabase> {
  if (!opening) {
    opening = openAndMigrate().catch(error => {
      opening = null; // allow a retry
      throw error;
    });
  }
  return opening;
}

/** Wipes all local data and the encryption key (account deletion / "reset app"). */
export async function destroyDatabase(): Promise<void> {
  await opening?.catch(() => undefined);
  opened?.destroy();
  opened = null;
  opening = null;
  await secureStorage.clearDatabaseKey();
}

export interface DatabaseInfo {
  cipherVersion: string;
  schemaVersion: number;
}

/** Diagnostics for developer screens and support (no data, only versions). */
export async function getDatabaseInfo(): Promise<DatabaseInfo> {
  const db = await getDatabase();
  const [cipher, schema] = await Promise.all([
    db.execute('PRAGMA cipher_version'),
    db.execute('PRAGMA user_version'),
  ]);
  return {
    cipherVersion: String(cipher.rows[0]?.cipher_version ?? 'unknown'),
    schemaVersion: Number(schema.rows[0]?.user_version ?? 0),
  };
}
