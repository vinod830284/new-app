import type { Migration } from '../migrate';

/** Listing & search v2: products a user opened (local stand-in for the backend's recently_viewed table). */
export const migration0008RecentlyViewed: Migration = {
  version: 8,
  name: 'recently_viewed',
  statements: [
    `CREATE TABLE recently_viewed (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      viewed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id)
    ) STRICT`,
    'CREATE INDEX idx_recently_viewed_user ON recently_viewed (user_id, viewed_at DESC)',
  ],
};
