import type { Migration } from '../migrate';

/**
 * Catalog foundation: sellers (with approval status), categories, products,
 * variants and images. Money is integer minor units (paise) + ISO-4217 code;
 * timestamps are ISO-8601 UTC strings. STRICT tables enforce column types.
 */
export const migration0001Catalog: Migration = {
  version: 1,
  name: 'catalog',
  statements: [
    `CREATE TABLE app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT`,
    `CREATE TABLE sellers (
      id TEXT PRIMARY KEY NOT NULL,
      display_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
      created_at TEXT NOT NULL
    ) STRICT`,
    `CREATE TABLE categories (
      id TEXT PRIMARY KEY NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      position INTEGER NOT NULL
    ) STRICT`,
    `CREATE TABLE products (
      id TEXT PRIMARY KEY NOT NULL,
      seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES categories(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
      currency TEXT NOT NULL CHECK (length(currency) = 3),
      status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'archived')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT`,
    'CREATE INDEX idx_products_listing ON products (status, category_id, created_at DESC, id DESC)',
    'CREATE INDEX idx_products_seller ON products (seller_id)',
    `CREATE TABLE product_variants (
      id TEXT PRIMARY KEY NOT NULL,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size TEXT NOT NULL,
      colour TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      price_minor INTEGER CHECK (price_minor IS NULL OR price_minor >= 0),
      stock INTEGER NOT NULL CHECK (stock >= 0),
      UNIQUE (product_id, size, colour)
    ) STRICT`,
    'CREATE INDEX idx_variants_product ON product_variants (product_id)',
    `CREATE TABLE product_images (
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      url TEXT NOT NULL,
      PRIMARY KEY (product_id, position)
    ) STRICT`,
  ],
};
