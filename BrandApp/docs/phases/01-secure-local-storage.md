# Phase 1: Secure local storage

**Status:** ✅ Done (2026-11-18)

## 1. Goal
Store all local data in an encrypted SQLite database whose key lives in Keychain/Keystore, with versioned
migrations, repository interfaces (so the NestJS API can replace SQLite later), and seeded dummy data.

**Done when:** the database file is unreadable without the key; migrations and repositories are tested.

## 2. What was built
| Deliverable | Files |
|---|---|
| Driver-agnostic database contract | `src/core/database/types.ts` (`SqlDatabase`) |
| SQLCipher driver (fails closed) | `src/core/database/opSqliteDriver.ts`; `package.json` → `"op-sqlite": { "sqlcipher": true }` |
| Open, verify key, migrate, narrow recovery | `src/core/database/database.ts` |
| Forward-only migrations | `src/core/database/migrate.ts`, `migrations/0001_catalog.ts` |
| 256-bit key in Keychain/Keystore | `src/core/storage/secureStorage.ts` (`getOrCreateDatabaseKey`) |
| Fresh-install credential reset | `src/core/storage/installGuard.ts` |
| Catalog domain + repository | `src/features/catalog/model/*`, `data/sqliteCatalogRepository.ts`, `data/index.ts` |
| Deterministic dummy data | `src/features/catalog/data/catalogSeed.ts` (64 products, 8 categories, 5 sellers) |
| Money type (integer paise) | `src/shared/utils/money.ts` |
| Startup gate | `src/app/DatabaseGate.tsx`, `src/app/localData.ts` |
| Backup / device-transfer exclusion | `android/app/src/main/res/xml/data_extraction_rules.xml`, `AndroidManifest.xml` |
| Test driver running real SQL | `src/test/sqlJsDatabase.ts` (sql.js) |

## 3. How it works
```
DatabaseGate → prepareLocalData → getDatabase()
   installGuard: fresh install? → clear leftover Keychain items (iOS keeps them after uninstall)
   key = Keychain/Keystore (create 32 random bytes on first use)
   open app.db with SQLCipher (driver rejects non-64-hex keys: an empty key would mean PLAINTEXT)
   SELECT from sqlite_master       ← a wrong key fails here (SQLITE_NOTADB, code 26)
   PRAGMA cipher_version / foreign_keys = ON
   runMigrations (PRAGMA user_version, one transaction per migration)
 → seedCatalog (once per seed version)
```
**Recovery** deletes and rebuilds the database **only** when the key was just created **and** SQLite
reports NOTADB (the old key is truly gone). BUSY, I/O, disk-full errors, or an existing key that doesn't
open the file, are surfaced and never fixed by deleting data.

**Buyer visibility** (active products of approved sellers) is enforced in the SQL of every repository query.

## 4. Decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| op-sqlite + SQLCipher | Maintained, fast, whole-file AES-256 | Plain SQLite + field encryption (leaks structure, easy to miss a field) |
| Hand-written SQL migrations | Small, reviewable, no ORM to learn; easy to audit for injection | Drizzle/TypeORM (more tooling for little gain at this size) |
| Key passed as a 64-hex passphrase | Simple, and 256 bits of entropy makes PBKDF2 harmless | Raw-key mode (skips the KDF; changing later forces a rebuild, so decide before real data, Phase 8) |
| Tests run real SQL via sql.js | Catches SQL bugs that mocks hide | Mocking the driver |
| `WHEN_UNLOCKED_THIS_DEVICE_ONLY` for the key | Strongest level with no background sync planned | `AFTER_FIRST_UNLOCK…` (only if background sync is added) |

## 5. Security review
An independent read-only audit found **no exploitable vulnerability**, and six risks, all fixed in this phase:

| Finding | Fix |
|---|---|
| An empty key makes op-sqlite create a **plaintext** DB, undetectable by the cipher check | Driver rejects any key that isn't 64 hex characters |
| Recovery wiped the DB on *any* error | Wipe only on new key + NOTADB |
| Android 12+ device-to-device transfer could leave the app stuck | `dataExtractionRules` exclude everything |
| iOS Keychain survives uninstall, so a reinstall could restore the old session | `installGuard` clears Keychain items on fresh install |
| The CSPRNG polyfill could be shadowed by a weaker one | Imported first in `index.js` |
| `LIMIT NaN` and unbounded search input | Validated and capped at 100 characters |

## 6. Verification
| Check | Result |
|---|---|
| `npm run validate` | ✔ 124/124 tests, coverage gates (`core/database` ≥ 80%, `catalog/data` ≥ 90%) |
| SQL injection and LIKE-wildcard tests | ✔ `' OR 1=1 --` and `%` return nothing; row counts unchanged |
| Pagination | ✔ every visible product exactly once, newest first; tampered cursor rejected |
| Android `assembleStagingRelease` / iOS simulator build | ✔ both compile with SQLCipher (`[OP-SQLITE] using sqlcipher`) |
| **On-device (iOS simulator)** | ✔ file header is random bytes (not `SQLite format 3`); `sqlite3` reports "file is not a database (26)"; no seed strings found in the file |
| **Recovery on device** | ✔ fresh-install guard → new key → old file rebuilt (salt changed); next launch kept the file (same salt) |

## 7. Known gaps and follow-ups
- **Phase 4:** logout/account switch must wipe or per-user-scope user data (`destroyDatabase()` exists);
  unsynced local writes need sync-before-wipe.
- **Phase 8:** measure open time on a low-end Android phone; decide raw-key vs passphrase **before** real data.
- **Before release:** recovery should also delete `-journal`/`-wal`/`-shm` files (needs a native helper).

## 8. How to extend
- New table or column: add `src/core/database/migrations/000N_<name>.ts` and append it to `migrations/index.ts`.
  Never edit a released migration.
- New data area: interface in `features/<x>/model/`, SQLite implementation in `features/<x>/data/`, the active
  instance exported from `data/index.ts`. Bound parameters only, zod-validate rows, access rules in the query.
- Tests: `createTestDatabase()` + `runMigrations()` + your seed, then assert through the repository.
