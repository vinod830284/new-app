/**
 * Driver-agnostic database contract. The app uses the SQLCipher-backed op-sqlite
 * driver; tests run the exact same SQL through sql.js. Repositories depend only on
 * this interface, never on a driver.
 */
export type SqlValue = string | number | null;

export type SqlRow = Record<string, unknown>;

export interface SqlResult {
  rows: SqlRow[];
  rowsAffected: number;
}

export interface SqlExecutor {
  /** Always use `?` placeholders for values — never string interpolation. */
  execute(sql: string, params?: readonly SqlValue[]): Promise<SqlResult>;
}

export interface SqlDatabase extends SqlExecutor {
  /** Runs `fn` atomically: commits on success, rolls back on any thrown error. */
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
