import type { SqlDatabase } from './types';

/**
 * Forward-only, versioned schema migrations.
 *
 * - The applied version is stored in SQLite's own `PRAGMA user_version`.
 * - Each migration runs inside a transaction together with its version bump, so a
 *   crash mid-migration leaves the database at the previous version, never half-migrated.
 * - Migrations are append-only: never edit a released migration — add a new one.
 */
export interface Migration {
  version: number;
  name: string;
  statements: readonly string[];
  /**
   * For table rebuilds (SQLite's "12-step" ALTER procedure): foreign keys are switched off around
   * the transaction, and `foreign_key_check` must pass before it commits.
   */
  foreignKeysOff?: boolean;
}

export function assertValidMigrations(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(
        `Migration "${migration.name}" has version ${migration.version}; expected ${
          index + 1
        } (versions must be 1..n with no gaps)`,
      );
    }
    if (migration.statements.length === 0) {
      throw new Error(`Migration ${migration.version} "${migration.name}" has no statements`);
    }
  });
}

export async function getSchemaVersion(db: SqlDatabase): Promise<number> {
  const { rows } = await db.execute('PRAGMA user_version');
  const version = Number(rows[0]?.user_version ?? 0);
  return Number.isInteger(version) ? version : 0;
}

/** Applies pending migrations; returns the versions that were applied. */
export async function runMigrations(
  db: SqlDatabase,
  migrations: readonly Migration[],
): Promise<number[]> {
  assertValidMigrations(migrations);
  const current = await getSchemaVersion(db);
  const latest = migrations.length;
  if (current > latest) {
    // A newer app version created this schema (app downgrade). Refuse rather than corrupt data.
    throw new Error(`Database schema v${current} is newer than this app supports (v${latest})`);
  }
  const applied: number[] = [];
  for (const migration of migrations.slice(current)) {
    if (migration.foreignKeysOff) {
      // Must be outside a transaction to take effect.
      await db.execute('PRAGMA foreign_keys = OFF');
    }
    try {
      await db.transaction(async tx => {
        for (const statement of migration.statements) {
          await tx.execute(statement);
        }
        if (migration.foreignKeysOff) {
          const { rows } = await tx.execute('PRAGMA foreign_key_check');
          if (rows.length > 0) {
            throw new Error(
              `Migration ${migration.version} left ${rows.length} broken foreign keys`,
            );
          }
        }
        // Integer from our own constant list — safe to inline (PRAGMA cannot take parameters).
        await tx.execute(`PRAGMA user_version = ${migration.version}`);
      });
    } finally {
      if (migration.foreignKeysOff) {
        await db.execute('PRAGMA foreign_keys = ON');
      }
    }
    applied.push(migration.version);
  }
  return applied;
}
