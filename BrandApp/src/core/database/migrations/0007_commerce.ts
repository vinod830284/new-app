import type { Migration } from '../migrate';

/**
 * Commerce v1: MRP (maximum retail price, ≥ selling price; discount % is derived, never stored) and a
 * rating summary per product (verified-buyer reviews come later, see docs/COMMERCE_ROADMAP.md).
 */
export const migration0007Commerce: Migration = {
  version: 7,
  name: 'commerce',
  statements: [
    'ALTER TABLE products ADD COLUMN mrp_minor INTEGER',
    'ALTER TABLE products ADD COLUMN rating_avg REAL NOT NULL DEFAULT 0',
    'ALTER TABLE products ADD COLUMN rating_count INTEGER NOT NULL DEFAULT 0',
    'UPDATE products SET mrp_minor = price_minor WHERE mrp_minor IS NULL',
  ],
};
