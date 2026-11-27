import { isSQLCipher } from '@op-engineering/op-sqlite';

import { StorageKeys } from '@/core/storage/kvStorage';
import { createTestDatabase } from '@/test/sqlJsDatabase';

import type { SqlDatabase } from './types';

// The real driver is native; route it to sql.js and simulate SQLCipher behaviour.
const mockDestroy = jest.fn();
const mockOpenEncryptedDatabase = jest.fn();
jest.mock('./opSqliteDriver', () => ({
  openEncryptedDatabase: (...args: unknown[]) => mockOpenEncryptedDatabase(...args),
}));

/** sql.js has no cipher_version pragma; answer it like SQLCipher would. */
/** SQLite primary result codes, as op-sqlite attaches them to errors. */
const SQLITE_BUSY = 5;
const SQLITE_NOTADB = 26;

function sqliteError(code: number): Error {
  const message = code === SQLITE_NOTADB ? 'file is not a database' : 'database is locked';
  return Object.assign(new Error(message), { code });
}

async function fakeEncryptedDb(options: { failWith?: number } = {}): Promise<SqlDatabase> {
  const db = await createTestDatabase();
  return {
    ...db,
    async execute(sql, params) {
      if (options.failWith !== undefined) {
        throw sqliteError(options.failWith);
      }
      if (sql === 'PRAGMA cipher_version') {
        return { rows: [{ cipher_version: '4.6.1 community' }], rowsAffected: 0 };
      }
      return db.execute(sql, params);
    },
  };
}

/**
 * Fresh module registry per test = fresh device: new Keychain + MMKV mocks too. The storage
 * modules are returned from the SAME registry so tests can arrange device state precisely.
 */
function loadModule() {
  let loaded!: typeof import('./database') & {
    secureStorage: typeof import('@/core/storage/secureStorage').secureStorage;
    kvStorage: typeof import('@/core/storage/kvStorage').kvStorage;
  };
  jest.isolateModules(() => {
    loaded = {
      ...require('./database'),
      secureStorage: require('@/core/storage/secureStorage').secureStorage,
      kvStorage: require('@/core/storage/kvStorage').kvStorage,
    };
  });
  return loaded;
}

function resetDevice(): void {
  mockDestroy.mockReset();
  mockOpenEncryptedDatabase.mockReset();
}

describe('getDatabase', () => {
  beforeEach(resetDevice);

  it('opens with the Keychain key, migrates, and shares one open between callers', async () => {
    const fake = await fakeEncryptedDb();
    mockOpenEncryptedDatabase.mockReturnValue({ db: fake, destroy: mockDestroy });
    const { getDatabase } = loadModule();

    const [a, b] = await Promise.all([getDatabase(), getDatabase()]);
    expect(a).toBe(b);
    expect(mockOpenEncryptedDatabase).toHaveBeenCalledTimes(1);
    const [name, key] = mockOpenEncryptedDatabase.mock.calls[0] as [string, string];
    expect(name).toBe('app.db');
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    const { rows } = await a.execute('PRAGMA user_version');
    expect(Number(rows[0]?.user_version)).toBeGreaterThan(0);
  });

  it('recreates the database only when its key was lost (new key + SQLITE_NOTADB)', async () => {
    const unreadable = await fakeEncryptedDb({ failWith: SQLITE_NOTADB });
    const fresh = await fakeEncryptedDb();
    mockOpenEncryptedDatabase
      .mockReturnValueOnce({ db: unreadable, destroy: mockDestroy })
      .mockReturnValueOnce({ db: fresh, destroy: mockDestroy });
    const { getDatabase } = loadModule();

    await expect(getDatabase()).resolves.toBe(fresh);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it('never deletes data when the EXISTING key does not open the file (corruption/tampering)', async () => {
    const device = loadModule();
    device.kvStorage.setString(StorageKeys.installMarker, 'installed'); // not a fresh install
    await device.secureStorage.getOrCreateDatabaseKey(); // the key already exists
    mockOpenEncryptedDatabase.mockReturnValue({
      db: await fakeEncryptedDb({ failWith: SQLITE_NOTADB }),
      destroy: mockDestroy,
    });
    const { getDatabase } = device;
    await expect(getDatabase()).rejects.toThrow('file is not a database');
    expect(mockDestroy).not.toHaveBeenCalled();
  });

  it('never deletes data on transient errors such as SQLITE_BUSY', async () => {
    mockOpenEncryptedDatabase.mockReturnValue({
      db: await fakeEncryptedDb({ failWith: SQLITE_BUSY }),
      destroy: mockDestroy,
    });
    const { getDatabase } = loadModule();
    await expect(getDatabase()).rejects.toThrow('database is locked');
    expect(mockDestroy).not.toHaveBeenCalled();
  });

  it('allows a retry after a failed open', async () => {
    const busy = await fakeEncryptedDb({ failWith: SQLITE_BUSY });
    mockOpenEncryptedDatabase.mockReturnValue({ db: busy, destroy: mockDestroy });
    const { getDatabase } = loadModule();
    await expect(getDatabase()).rejects.toThrow();

    const fresh = await fakeEncryptedDb();
    mockOpenEncryptedDatabase.mockReturnValue({ db: fresh, destroy: mockDestroy });
    await expect(getDatabase()).resolves.toBe(fresh);
  });
});

describe('destroyDatabase / getDatabaseInfo', () => {
  beforeEach(resetDevice);

  it('reports cipher and schema versions without exposing data', async () => {
    mockOpenEncryptedDatabase.mockReturnValue({
      db: await fakeEncryptedDb(),
      destroy: mockDestroy,
    });
    const { getDatabaseInfo } = loadModule();
    const info = await getDatabaseInfo();
    expect(info.cipherVersion).toContain('4.6');
    expect(info.schemaVersion).toBeGreaterThan(0);
  });

  it('wipes the file AND rotates the key, so old data can never be reopened', async () => {
    mockOpenEncryptedDatabase.mockReturnValue({
      db: await fakeEncryptedDb(),
      destroy: mockDestroy,
    });
    const { getDatabase, destroyDatabase } = loadModule();
    await getDatabase();
    const firstKey = (mockOpenEncryptedDatabase.mock.calls[0] as [string, string])[1];

    await destroyDatabase();
    expect(mockDestroy).toHaveBeenCalledTimes(1);

    mockOpenEncryptedDatabase.mockReturnValue({
      db: await fakeEncryptedDb(),
      destroy: mockDestroy,
    });
    await getDatabase();
    const secondKey = (mockOpenEncryptedDatabase.mock.calls[1] as [string, string])[1];
    expect(secondKey).not.toBe(firstKey);
  });
});

describe('openEncryptedDatabase (real driver module)', () => {
  it('fails closed when the native build lacks SQLCipher', () => {
    const actual = jest.requireActual<typeof import('./opSqliteDriver')>('./opSqliteDriver');
    jest.mocked(isSQLCipher).mockReturnValueOnce(false);
    expect(() => actual.openEncryptedDatabase('app.db', 'a'.repeat(64))).toThrow(
      /refusing to open an unencrypted database/,
    );
  });

  it.each(['', 'short', 'A'.repeat(64), `${'a'.repeat(63)}g`])(
    'rejects malformed keys (an empty key would create a PLAINTEXT database): %p',
    key => {
      const actual = jest.requireActual<typeof import('./opSqliteDriver')>('./opSqliteDriver');
      expect(() => actual.openEncryptedDatabase('app.db', key)).toThrow(/256-bit hex/);
    },
  );
});
