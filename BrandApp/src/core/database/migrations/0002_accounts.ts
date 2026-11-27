import type { Migration } from '../migrate';

/**
 * Local accounts (until the NestJS backend exists): users, refresh-token sessions, and the link
 * between a user and their seller profile. Passwords and tokens are stored only as hashes.
 */
export const migration0002Accounts: Migration = {
  version: 2,
  name: 'accounts',
  statements: [
    `CREATE TABLE users (
      id TEXT PRIMARY KEY NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
      locked_until TEXT,
      created_at TEXT NOT NULL
    ) STRICT`,
    `CREATE TABLE sessions (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      refresh_token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    ) STRICT`,
    'CREATE INDEX idx_sessions_user ON sessions (user_id)',
    'ALTER TABLE sellers ADD COLUMN user_id TEXT REFERENCES users(id)',
    'CREATE UNIQUE INDEX idx_sellers_user ON sellers (user_id) WHERE user_id IS NOT NULL',
  ],
};
