import initSqlJs from 'sql.js';

import type { SqlDatabase, SqlExecutor, SqlResult, SqlRow, SqlValue } from '@/core/database/types';

/**
 * In-memory SQLite (sql.js) implementing the app's SqlDatabase contract, so tests
 * execute the REAL migrations and repository SQL. Not encrypted — encryption is
 * covered by the op-sqlite/SQLCipher driver and on-device checks.
 */
type SqlJs = Awaited<ReturnType<typeof initSqlJs>>;
let sqlJs: Promise<SqlJs> | null = null;

export async function createTestDatabase(): Promise<SqlDatabase> {
  sqlJs ??= initSqlJs();
  const SQL = await sqlJs;
  const db = new SQL.Database();
  db.exec('PRAGMA foreign_keys = ON');

  const executor: SqlExecutor = {
    async execute(sql: string, params: readonly SqlValue[] = []): Promise<SqlResult> {
      const statement = db.prepare(sql);
      try {
        statement.bind([...params]);
        const rows: SqlRow[] = [];
        while (statement.step()) {
          rows.push(statement.getAsObject() as SqlRow);
        }
        return { rows, rowsAffected: db.getRowsModified() };
      } finally {
        statement.free();
      }
    },
  };

  // Transactions are QUEUED, like op-sqlite (its transaction lock): concurrent callers run one after
  // another, never interleaved on the single connection.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    ...executor,
    transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const run = async () => {
        db.exec('BEGIN');
        try {
          const result = await fn(executor);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
    async close() {
      db.close();
    },
  };
}
