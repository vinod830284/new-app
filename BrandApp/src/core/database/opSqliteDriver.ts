import { isSQLCipher, open, type DB, type Scalar } from '@op-engineering/op-sqlite';

import type { SqlDatabase, SqlExecutor, SqlResult, SqlValue } from './types';

/**
 * SqlDatabase implementation over op-sqlite compiled with SQLCipher
 * (`"op-sqlite": { "sqlcipher": true }` in package.json).
 */
function toResult(result: { rows: Record<string, Scalar>[]; rowsAffected: number }): SqlResult {
  return { rows: result.rows, rowsAffected: result.rowsAffected };
}

function wrap(db: DB): SqlDatabase {
  const executor: SqlExecutor = {
    execute: async (sql, params) =>
      toResult(await db.execute(sql, params as SqlValue[] | undefined)),
  };
  return {
    ...executor,
    async transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      let value: T | undefined;
      await db.transaction(async tx => {
        value = await fn({
          execute: async (sql, params) =>
            toResult(await tx.execute(sql, params as SqlValue[] | undefined)),
        });
      });
      return value as T;
    },
    async close() {
      db.close();
    },
  };
}

export interface OpenedDatabase {
  db: SqlDatabase;
  /** Deletes the database file (used for recovery and full data wipes). */
  destroy: () => void;
}

/** op-sqlite silently skips keying for an empty key, producing a PLAINTEXT database. */
const KEY_FORMAT = /^[0-9a-f]{64}$/;

export function openEncryptedDatabase(name: string, encryptionKey: string): OpenedDatabase {
  if (!KEY_FORMAT.test(encryptionKey)) {
    throw new Error('Refusing to open the database: encryption key must be 256-bit hex');
  }
  if (!isSQLCipher()) {
    // Fail closed: never fall back to an unencrypted database.
    throw new Error(
      'op-sqlite is not built with SQLCipher — refusing to open an unencrypted database',
    );
  }
  const raw = open({ name, encryptionKey });
  return {
    db: wrap(raw),
    destroy: () => raw.delete(),
  };
}
