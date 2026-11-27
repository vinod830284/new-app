import type { Migration } from '../migrate';

/**
 * Cart, delivery addresses and orders (local stand-in for the backend's order service).
 *
 * - Money: integer paise only (CHECK constraints), totals stored as computed at placement.
 * - Orders SNAPSHOT what was bought (title, size, colour, unit price) and where it goes (address
 *   fields): later product or address edits never rewrite history.
 * - `idempotency_key` is UNIQUE per user: retrying "Place order" can never create a second order.
 */
export const migration0005Orders: Migration = {
  version: 5,
  name: 'orders',
  statements: [
    `CREATE TABLE cart_items (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
      added_at TEXT NOT NULL,
      PRIMARY KEY (user_id, variant_id)
    ) STRICT`,
    `CREATE TABLE addresses (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      line1 TEXT NOT NULL,
      line2 TEXT,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL CHECK (length(pincode) = 6),
      is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
      created_at TEXT NOT NULL
    ) STRICT`,
    'CREATE INDEX idx_addresses_user ON addresses (user_id)',
    `CREATE TABLE orders (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('placed', 'shipped', 'delivered', 'cancelled')),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cod')),
      currency TEXT NOT NULL CHECK (length(currency) = 3),
      subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor >= 0),
      shipping_minor INTEGER NOT NULL CHECK (shipping_minor >= 0),
      total_minor INTEGER NOT NULL CHECK (total_minor = subtotal_minor + shipping_minor),
      ship_name TEXT NOT NULL,
      ship_phone TEXT NOT NULL,
      ship_line1 TEXT NOT NULL,
      ship_line2 TEXT,
      ship_city TEXT NOT NULL,
      ship_state TEXT NOT NULL,
      ship_pincode TEXT NOT NULL,
      placed_at TEXT NOT NULL,
      UNIQUE (user_id, idempotency_key)
    ) STRICT`,
    'CREATE INDEX idx_orders_user ON orders (user_id, placed_at DESC)',
    `CREATE TABLE order_items (
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      variant_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      title TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      size TEXT NOT NULL,
      colour TEXT NOT NULL,
      unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
      quantity INTEGER NOT NULL CHECK (quantity >= 1),
      line_total_minor INTEGER NOT NULL CHECK (line_total_minor = unit_price_minor * quantity),
      PRIMARY KEY (order_id, variant_id)
    ) STRICT`,
  ],
};
