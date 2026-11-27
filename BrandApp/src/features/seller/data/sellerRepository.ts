import { z } from 'zod';

import { newId } from '@/core/crypto/ids';
import type { SqlDatabase, SqlExecutor } from '@/core/database/types';
import { assertCan, type User } from '@/features/auth';
import { currencyCodeSchema, money } from '@/shared/utils/money';

import { validateProduct, type ProductDraft, type ProductStatus } from '../model/productForm';
import { SellerError } from '../model/errors';
import type {
  ReceivedOrder,
  SellerDashboard,
  SellerProduct,
  SellerProductSummary,
} from '../model/types';
import { formatRupeesInput } from '../model/rupees';

/**
 * Seller data access (stand-in for the backend's seller API). EVERY method:
 *  - checks the permission itself (hiding screens is UX; this is the security boundary)
 *  - takes the seller id from the signed-in user, never from input
 *  - only reads or writes rows whose seller_id is that id
 * so a seller can never see or change another seller's products, stock or orders.
 */
const statusSchema = z.enum(['draft', 'active', 'archived']);

/** Upper bound for the seller's list (photos live in rows until S3 uploads: keep pages small). */
export const MAX_LISTED_PRODUCTS = 100;

const productSummaryRow = z.object({
  id: z.string(),
  title: z.string(),
  status: statusSchema,
  price_minor: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  thumbnail_url: z.string().nullable(),
  variant_count: z.number().int().nonnegative(),
  units: z.number().int().nonnegative(),
});

function sellerOf(user: User): string {
  // Guaranteed by assertCan('seller:…'), which requires an approved seller.
  return user.seller!.id;
}

async function categoryIds(db: SqlExecutor): Promise<string[]> {
  const { rows } = await db.execute('SELECT id FROM categories');
  return rows.map(r => String(r.id));
}

async function ownsProduct(db: SqlExecutor, sellerId: string, productId: string): Promise<boolean> {
  const { rows } = await db.execute('SELECT 1 FROM products WHERE id = ? AND seller_id = ?', [
    productId,
    sellerId,
  ]);
  return rows.length > 0;
}

export function createSellerRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => Date = () => new Date(),
) {
  async function readProduct(
    db: SqlExecutor,
    sellerId: string,
    id: string,
  ): Promise<SellerProduct | null> {
    const { rows } = await db.execute(
      `SELECT id, status, title, description, category_id, price_minor, currency
         FROM products WHERE id = ? AND seller_id = ?`,
      [id, sellerId],
    );
    if (!rows[0]) return null;
    const p = z
      .object({
        id: z.string(),
        status: statusSchema,
        title: z.string(),
        description: z.string(),
        category_id: z.string(),
        price_minor: z.number().int(),
        currency: currencyCodeSchema,
      })
      .parse(rows[0]);
    const [variants, images] = await Promise.all([
      db.execute(
        'SELECT id, size, colour, stock FROM product_variants WHERE product_id = ? ORDER BY rowid',
        [id],
      ),
      db.execute('SELECT url FROM product_images WHERE product_id = ? ORDER BY position', [id]),
    ]);
    return {
      id: p.id,
      status: p.status,
      title: p.title,
      description: p.description,
      categoryId: p.category_id,
      price: money(p.price_minor, p.currency),
      variants: variants.rows.map(v => ({
        id: String(v.id),
        size: String(v.size),
        colour: String(v.colour),
        stock: Number(v.stock),
      })),
      images: images.rows.map(i => String(i.url)),
    };
  }

  return {
    async getDashboard(user: User | null): Promise<SellerDashboard> {
      assertCan(user, 'seller:dashboard');
      const seller = user.seller!;
      const db = await getDb();
      const [counts, stock, open, revenue] = await Promise.all([
        db.execute(
          'SELECT status, count(*) AS n FROM products WHERE seller_id = ? GROUP BY status',
          [seller.id],
        ),
        db.execute(
          `SELECT coalesce(sum(v.stock), 0) AS units
             FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.seller_id = ?`,
          [seller.id],
        ),
        db.execute(
          `SELECT count(DISTINCT oi.order_id) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id
            WHERE oi.seller_id = ? AND oi.fulfilment_status = 'pending' AND o.status != 'cancelled'`,
          [seller.id],
        ),
        db.execute(
          `SELECT coalesce(sum(oi.line_total_minor), 0) AS total FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
            WHERE oi.seller_id = ? AND oi.fulfilment_status != 'cancelled' AND o.status != 'cancelled'`,
          [seller.id],
        ),
      ]);
      const products = { active: 0, draft: 0, archived: 0 };
      for (const row of counts.rows) {
        products[statusSchema.parse(row.status)] = Number(row.n);
      }
      return {
        storeName: seller.storeName,
        products,
        unitsInStock: Number(stock.rows[0]?.units ?? 0),
        openOrders: Number(open.rows[0]?.n ?? 0),
        revenue: money(Number(revenue.rows[0]?.total ?? 0)),
      };
    },

    async listProducts(user: User | null, status?: ProductStatus): Promise<SellerProductSummary[]> {
      assertCan(user, 'seller:manage-products');
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT p.id, p.title, p.status, p.price_minor, p.currency,
                (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY position LIMIT 1) AS thumbnail_url,
                (SELECT count(*) FROM product_variants v WHERE v.product_id = p.id) AS variant_count,
                (SELECT coalesce(sum(stock), 0) FROM product_variants v WHERE v.product_id = p.id) AS units
           FROM products p
          WHERE p.seller_id = ? ${status ? 'AND p.status = ?' : ''}
          ORDER BY p.updated_at DESC, p.id DESC LIMIT ${MAX_LISTED_PRODUCTS}`,
        status ? [sellerOf(user), status] : [sellerOf(user)],
      );
      return rows.map(row => {
        const r = productSummaryRow.parse(row);
        return {
          id: r.id,
          title: r.title,
          status: r.status,
          price: money(r.price_minor, r.currency),
          thumbnailUrl: r.thumbnail_url,
          variantCount: r.variant_count,
          unitsInStock: r.units,
        };
      });
    },

    /** Own products only (any status); anyone else's id is "not found". */
    async getProduct(user: User | null, id: string): Promise<SellerProduct | null> {
      assertCan(user, 'seller:manage-products');
      return readProduct(await getDb(), sellerOf(user), id);
    },

    /**
     * Creates (no id) or updates the seller's product: fields, variants (matched by size + colour, so
     * existing variant ids survive and carts keep working) and photos, in ONE transaction.
     */
    async saveProduct(
      user: User | null,
      draft: ProductDraft,
      status: ProductStatus,
      id?: string,
      loadedStock?: Record<string, number>,
    ): Promise<SellerProduct> {
      assertCan(user, 'seller:manage-products');
      const sellerId = sellerOf(user);
      const db = await getDb();
      const productId = id ?? newId('prd');
      await db.transaction(async tx => {
        const result = validateProduct(draft, status, await categoryIds(tx));
        if (!result.ok) throw new SellerError('invalid', result.errors);
        const input = result.input;
        const at = now().toISOString();
        if (id) {
          if (!(await ownsProduct(tx, sellerId, id))) throw new SellerError('not_found');
          await tx.execute(
            `UPDATE products SET title = ?, description = ?, category_id = ?, price_minor = ?, status = ?, updated_at = ?
              WHERE id = ? AND seller_id = ?`,
            [
              input.title,
              input.description,
              input.categoryId,
              input.priceMinor,
              status,
              at,
              id,
              sellerId,
            ],
          );
        } else {
          await tx.execute(
            `INSERT INTO products (id, seller_id, category_id, title, description, price_minor, currency, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?)`,
            [
              productId,
              sellerId,
              input.categoryId,
              input.title,
              input.description,
              input.priceMinor,
              status,
              at,
              at,
            ],
          );
        }

        // Variants: keep matching (size, colour), update stock; add new; remove dropped.
        const existing = await tx.execute(
          'SELECT id, size, colour FROM product_variants WHERE product_id = ?',
          [productId],
        );
        const byKey = new Map(existing.rows.map(r => [`${r.size}|${r.colour}`, String(r.id)]));
        const keep = new Set<string>();
        for (const variant of input.variants) {
          const key = `${variant.size}|${variant.colour}`;
          const variantId = byKey.get(key);
          if (variantId) {
            keep.add(variantId);
            const loaded = loadedStock?.[key];
            if (loaded === undefined) {
              await tx.execute('UPDATE product_variants SET stock = ? WHERE id = ?', [
                variant.stock,
                variantId,
              ]);
            } else if (loaded !== variant.stock) {
              // Compare-and-set: if orders changed the stock since the form was opened, refuse
              // rather than silently undoing them (Phase 8 security review R3: overselling).
              const updated = await tx.execute(
                'UPDATE product_variants SET stock = ? WHERE id = ? AND stock = ?',
                [variant.stock, variantId, loaded],
              );
              if (updated.rowsAffected !== 1) throw new SellerError('stock_changed');
            }
            // Unchanged in the form: leave the live value alone (it may have moved with orders).
          } else {
            const newVariantId = newId('var');
            keep.add(newVariantId);
            const sku = `${productId}-${variant.size}-${variant.colour}`
              .toUpperCase()
              .replace(/\s+/g, '');
            await tx.execute(
              `INSERT INTO product_variants (id, product_id, size, colour, sku, price_minor, stock)
               VALUES (?, ?, ?, ?, ?, NULL, ?)`,
              [newVariantId, productId, variant.size, variant.colour, sku, variant.stock],
            );
          }
        }
        for (const variantId of byKey.values()) {
          if (!keep.has(variantId)) {
            await tx.execute('DELETE FROM product_variants WHERE id = ?', [variantId]);
          }
        }

        await tx.execute('DELETE FROM product_images WHERE product_id = ?', [productId]);
        for (const [position, url] of input.images.entries()) {
          await tx.execute(
            'INSERT INTO product_images (product_id, position, url) VALUES (?, ?, ?)',
            [productId, position, url],
          );
        }
      });
      const saved = await readProduct(db, sellerId, productId);
      if (!saved) throw new SellerError('not_found');
      return saved;
    },

    /**
     * Publish / unpublish / archive. Changes ONLY the status (never stock or other fields). Publishing
     * re-validates the stored product (e.g. it needs a photo).
     */
    async setStatus(user: User | null, id: string, status: ProductStatus): Promise<SellerProduct> {
      assertCan(user, 'seller:manage-products');
      const sellerId = sellerOf(user);
      const db = await getDb();
      await db.transaction(async tx => {
        const current = await readProduct(tx, sellerId, id);
        if (!current) throw new SellerError('not_found');
        if (status === 'active') {
          const check = validateProduct(
            {
              title: current.title,
              description: current.description,
              categoryId: current.categoryId,
              price: formatRupeesInput(current.price.amountMinor),
              variants: current.variants.map(({ size, colour, stock }) => ({
                size,
                colour,
                stock,
              })),
              images: current.images,
            },
            'active',
            await categoryIds(tx),
          );
          if (!check.ok) throw new SellerError('invalid', check.errors);
        }
        await tx.execute(
          'UPDATE products SET status = ?, updated_at = ? WHERE id = ? AND seller_id = ?',
          [status, now().toISOString(), id, sellerId],
        );
      });
      const updated = await readProduct(db, sellerId, id);
      if (!updated) throw new SellerError('not_found');
      return updated;
    },

    async setStock(user: User | null, variantId: string, stock: number): Promise<void> {
      assertCan(user, 'seller:manage-products');
      if (!Number.isInteger(stock) || stock < 0 || stock > 9999) throw new SellerError('invalid');
      const db = await getDb();
      const updated = await db.execute(
        `UPDATE product_variants SET stock = ?
          WHERE id = ? AND product_id IN (SELECT id FROM products WHERE seller_id = ?)`,
        [stock, variantId, sellerOf(user)],
      );
      if (updated.rowsAffected !== 1) throw new SellerError('not_found');
    },

    /** Orders containing this seller's lines, newest first; other sellers' lines are never included. */
    async listReceivedOrders(user: User | null): Promise<ReceivedOrder[]> {
      assertCan(user, 'seller:manage-products');
      const db = await getDb();
      const sellerId = sellerOf(user);
      const { rows } = await db.execute(
        `SELECT DISTINCT o.id FROM orders o JOIN order_items oi ON oi.order_id = o.id
          WHERE oi.seller_id = ? ORDER BY o.placed_at DESC, o.id DESC LIMIT 200`,
        [sellerId],
      );
      const orders = await Promise.all(rows.map(r => this.getReceivedOrder(user, String(r.id))));
      return orders.filter((o): o is ReceivedOrder => o !== null);
    },

    async getReceivedOrder(user: User | null, orderId: string): Promise<ReceivedOrder | null> {
      assertCan(user, 'seller:manage-products');
      const db = await getDb();
      const sellerId = sellerOf(user);
      const items = await db.execute(
        `SELECT variant_id, title, size, colour, quantity, line_total_minor, fulfilment_status
           FROM order_items WHERE order_id = ? AND seller_id = ? ORDER BY rowid`,
        [orderId, sellerId],
      );
      if (!items.rows.length) return null; // not this seller's order
      const order = await db.execute(
        `SELECT id, placed_at, status, currency, ship_name, ship_phone, ship_line1, ship_line2,
                ship_city, ship_state, ship_pincode FROM orders WHERE id = ?`,
        [orderId],
      );
      const o = order.rows[0]!;
      const currency = currencyCodeSchema.parse(o.currency);
      const lines = items.rows.map(i => ({
        variantId: String(i.variant_id),
        title: String(i.title),
        size: String(i.size),
        colour: String(i.colour),
        quantity: Number(i.quantity),
        lineTotal: money(Number(i.line_total_minor), currency),
        fulfilment: z.enum(['pending', 'shipped', 'cancelled']).parse(i.fulfilment_status),
      }));
      return {
        id: String(o.id),
        placedAt: String(o.placed_at),
        status: z.enum(['placed', 'shipped', 'delivered', 'cancelled']).parse(o.status),
        items: lines,
        total: money(
          lines.reduce((sum, line) => sum + line.lineTotal.amountMinor, 0),
          currency,
        ),
        shipTo: {
          fullName: String(o.ship_name),
          phone: String(o.ship_phone),
          line1: String(o.ship_line1),
          ...(o.ship_line2 ? { line2: String(o.ship_line2) } : {}),
          city: String(o.ship_city),
          state: String(o.ship_state),
          pincode: String(o.ship_pincode),
        },
      };
    },

    /**
     * Ships this seller's pending lines of an order. When every line of the order (all sellers) is
     * shipped, the order itself becomes "shipped" for the buyer.
     */
    async markShipped(user: User | null, orderId: string): Promise<ReceivedOrder> {
      assertCan(user, 'seller:manage-products');
      const sellerId = sellerOf(user);
      const db = await getDb();
      await db.transaction(async tx => {
        const updated = await tx.execute(
          `UPDATE order_items SET fulfilment_status = 'shipped'
            WHERE order_id = ? AND seller_id = ? AND fulfilment_status = 'pending'
              AND (SELECT status FROM orders WHERE id = ?) = 'placed'`,
          [orderId, sellerId, orderId],
        );
        if (updated.rowsAffected === 0) throw new SellerError('not_shippable');
        await tx.execute(
          `UPDATE orders SET status = 'shipped'
            WHERE id = ? AND status = 'placed' AND NOT EXISTS (
              SELECT 1 FROM order_items WHERE order_id = ? AND fulfilment_status = 'pending')`,
          [orderId, orderId],
        );
      });
      const order = await this.getReceivedOrder(user, orderId);
      if (!order) throw new SellerError('not_found');
      return order;
    },
  };
}

/** The local "server"; clients use the SellerRepository contract. */
export type LocalSellerBackend = ReturnType<typeof createSellerRepository>;
