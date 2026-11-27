import type { Migration } from '../migrate';

/**
 * Sign-in moves from email + password to phone + OTP.
 *
 * `users` is rebuilt (SQLite can't drop NOT NULL): email and password columns go, `phone` (E.164,
 * UNIQUE: one account per number) comes in. Accounts created before this migration keep their id,
 * name and data but have no phone; demo accounts get theirs from the demo seed (dev builds).
 *
 * `otp_challenges`: one row per code sent. Only a scrypt hash of the code is stored. A verified
 * challenge for an unknown number carries a short-lived registration ticket (hash only) that the
 * profile step redeems, so the account is created only after the number is proven.
 */
export const migration0004PhoneAuth: Migration = {
  version: 4,
  name: 'phone-auth',
  foreignKeysOff: true,
  statements: [
    `CREATE TABLE users_new (
      id TEXT PRIMARY KEY NOT NULL,
      phone TEXT UNIQUE,
      display_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    ) STRICT`,
    'INSERT INTO users_new (id, phone, display_name, created_at) SELECT id, NULL, display_name, created_at FROM users',
    'DROP TABLE users',
    'ALTER TABLE users_new RENAME TO users',
    `CREATE TABLE otp_challenges (
      id TEXT PRIMARY KEY NOT NULL,
      phone TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
      consumed_at TEXT,
      registration_token_hash TEXT UNIQUE,
      registration_expires_at TEXT
    ) STRICT`,
    'CREATE INDEX idx_otp_phone ON otp_challenges (phone, created_at)',
  ],
};
