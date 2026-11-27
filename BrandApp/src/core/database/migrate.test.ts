import { createTestDatabase } from '@/test/sqlJsDatabase';

import { assertValidMigrations, getSchemaVersion, runMigrations, type Migration } from './migrate';
import { migrations } from './migrations';

describe('runMigrations', () => {
  it('applies every migration to a fresh database and records the version', async () => {
    const db = await createTestDatabase();
    await expect(runMigrations(db, migrations)).resolves.toEqual(migrations.map(m => m.version));
    expect(await getSchemaVersion(db)).toBe(migrations.length);
  });

  it('is a no-op when the schema is current', async () => {
    const db = await createTestDatabase();
    await runMigrations(db, migrations);
    await expect(runMigrations(db, migrations)).resolves.toEqual([]);
  });

  it('applies only pending migrations', async () => {
    const db = await createTestDatabase();
    const first: Migration = {
      version: 1,
      name: 'one',
      statements: ['CREATE TABLE a (id INTEGER)'],
    };
    const second: Migration = {
      version: 2,
      name: 'two',
      statements: ['CREATE TABLE b (id INTEGER)'],
    };
    await runMigrations(db, [first]);
    await expect(runMigrations(db, [first, second])).resolves.toEqual([2]);
  });

  it('rolls back a failing migration completely (no partial schema, version unchanged)', async () => {
    const db = await createTestDatabase();
    const broken: Migration = {
      version: 1,
      name: 'broken',
      statements: ['CREATE TABLE partial (id INTEGER)', 'THIS IS NOT SQL'],
    };
    await expect(runMigrations(db, [broken])).rejects.toThrow();
    expect(await getSchemaVersion(db)).toBe(0);
    const { rows } = await db.execute("SELECT name FROM sqlite_master WHERE name = 'partial'");
    expect(rows).toHaveLength(0);
  });

  it('refuses to run against a schema from a newer app version', async () => {
    const db = await createTestDatabase();
    await db.execute('PRAGMA user_version = 99');
    await expect(runMigrations(db, migrations)).rejects.toThrow(/newer than this app supports/);
  });

  it('rejects gaps, duplicates and empty migrations', () => {
    expect(() =>
      assertValidMigrations([{ version: 2, name: 'x', statements: ['SELECT 1'] }]),
    ).toThrow();
    expect(() => assertValidMigrations([{ version: 1, name: 'x', statements: [] }])).toThrow();
    expect(() => assertValidMigrations(migrations)).not.toThrow();
  });

  it('enforces schema constraints (integer money, allowed statuses, foreign keys)', async () => {
    const db = await createTestDatabase();
    await runMigrations(db, migrations);
    await expect(
      db.execute(
        "INSERT INTO sellers (id, display_name, status, created_at) VALUES ('s1', 'X', 'superuser', '2026-01-01T00:00:00Z')",
      ),
    ).rejects.toThrow();
    await db.execute(
      "INSERT INTO sellers (id, display_name, status, created_at) VALUES ('s1', 'X', 'approved', '2026-01-01T00:00:00Z')",
    );
    await db.execute("INSERT INTO categories VALUES ('c1', 'c', 'C', 0)");
    await expect(
      db.execute(
        "INSERT INTO products VALUES ('p1','s1','c1','T','D', 99.5,'INR','active','t','t')",
      ),
    ).rejects.toThrow(); // STRICT: fractional money rejected
    await expect(
      db.execute(
        "INSERT INTO products VALUES ('p2','missing','c1','T','D', 100,'INR','active','t','t')",
      ),
    ).rejects.toThrow(); // foreign key
  });
});

describe('0004 phone-auth (users table rebuild)', () => {
  it('keeps existing accounts and everything linked to them; foreign keys stay on', async () => {
    const db = await createTestDatabase();
    await runMigrations(db, migrations.slice(0, 3)); // an install from before phone sign-in
    await db.execute(
      "INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES ('usr_old', 'old@x.test', 'Old', 'h', '2026-01-01T00:00:00Z')",
    );
    await db.execute(
      "INSERT INTO sessions (id, user_id, refresh_token_hash, created_at, expires_at) VALUES ('ses_1', 'usr_old', 'th', '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z')",
    );
    await db.execute(
      "INSERT INTO sellers (id, display_name, status, created_at, user_id) VALUES ('sel_x', 'Old Store', 'approved', '2026-01-01T00:00:00Z', 'usr_old')",
    );

    await runMigrations(db, migrations);

    const { rows } = await db.execute('SELECT id, phone, display_name FROM users');
    expect(rows).toEqual([{ id: 'usr_old', phone: null, display_name: 'Old' }]);
    const links = await db.execute(
      "SELECT (SELECT count(*) FROM sessions WHERE user_id = 'usr_old') AS sessions, (SELECT user_id FROM sellers WHERE id = 'sel_x') AS seller_user",
    );
    expect(links.rows[0]).toEqual({ sessions: 1, seller_user: 'usr_old' });

    const fk = await db.execute('PRAGMA foreign_keys');
    expect(fk.rows[0]?.foreign_keys).toBe(1);
    // References still point at the rebuilt table.
    await expect(
      db.execute(
        "INSERT INTO sessions (id, user_id, refresh_token_hash, created_at, expires_at) VALUES ('ses_2', 'usr_missing', 'x', 'a', 'b')",
      ),
    ).rejects.toThrow();
    // One account per number.
    await db.execute("UPDATE users SET phone = '+919000000009' WHERE id = 'usr_old'");
    await expect(
      db.execute(
        "INSERT INTO users (id, phone, display_name, created_at) VALUES ('usr_dup', '+919000000009', 'Dup', 'x')",
      ),
    ).rejects.toThrow();
  });
});
