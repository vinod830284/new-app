import type { Migration } from '../migrate';

/**
 * Seller tools: each order line records its seller (so a seller sees exactly their own lines of an
 * order) and its fulfilment state. Existing lines are backfilled from the product's seller.
 */
export const migration0006SellerFulfilment: Migration = {
  version: 6,
  name: 'seller-fulfilment',
  statements: [
    "ALTER TABLE order_items ADD COLUMN seller_id TEXT NOT NULL DEFAULT ''",
    `ALTER TABLE order_items ADD COLUMN fulfilment_status TEXT NOT NULL DEFAULT 'pending'
       CHECK (fulfilment_status IN ('pending', 'shipped', 'cancelled'))`,
    `UPDATE order_items SET seller_id = coalesce(
       (SELECT seller_id FROM products WHERE products.id = order_items.product_id), '')`,
    'CREATE INDEX idx_order_items_seller ON order_items (seller_id, order_id)',
  ],
};
