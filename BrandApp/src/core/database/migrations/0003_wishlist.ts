import type { Migration } from '../migrate';

/** Per-user saved products. Removing a user or product removes their wishlist rows. */
export const migration0003Wishlist: Migration = {
  version: 3,
  name: 'wishlist',
  statements: [
    `CREATE TABLE wishlist_items (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id)
    ) STRICT`,
    'CREATE INDEX idx_wishlist_user ON wishlist_items (user_id, created_at DESC)',
  ],
};
