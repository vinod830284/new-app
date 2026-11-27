import { z } from 'zod';

import type { SqlDatabase, SqlValue } from '@/core/database/types';
import { currencyCodeSchema, money } from '@/shared/utils/money';

import type { CatalogRepository } from '../model/catalogRepository';
import { compareSizes } from '../model/sizeOrder';
import { didYouMean, tokenize } from '../model/typo';
import type { FacetScope, Product, ProductSort, ProductSummary } from '../model/types';

/**
 * SQLite implementation of CatalogRepository.
 * - Values are always bound parameters (`?`), never interpolated.
 * - Every row is validated with zod: data read from disk is treated as untrusted input.
 * - Buyer visibility rule lives in the query (VISIBLE), not in the UI.
 * - Keyset pagination on (created_at DESC, id DESC): stable under inserts, O(log n).
 */
const VISIBLE = "p.status = 'active' AND s.status = 'approved'";
const MAX_LIMIT = 50;
const MAX_SEARCH_LENGTH = 100;

const categoryRow = z.object({ id: z.string(), slug: z.string(), name: z.string() });

const summaryRow = z.object({
  id: z.string(),
  title: z.string(),
  category_id: z.string(),
  seller_id: z.string(),
  seller_name: z.string(),
  price_minor: z.number().int().nonnegative(),
  mrp_minor: z.number().int().nonnegative().nullable(),
  rating_avg: z.number().nonnegative(),
  rating_count: z.number().int().nonnegative(),
  currency: currencyCodeSchema,
  created_at: z.string(),
  thumbnail_url: z.string().nullable(),
  total_stock: z.number().int().nonnegative().nullable(),
});

const detailRow = summaryRow.omit({ thumbnail_url: true, total_stock: true }).extend({
  description: z.string(),
});

const variantRow = z.object({
  id: z.string(),
  size: z.string(),
  colour: z.string(),
  sku: z.string(),
  price_minor: z.number().int().nonnegative().nullable(),
  stock: z.number().int().nonnegative(),
});

/**
 * Keyset cursor. `sort` is part of the cursor, so a cursor from one sort order is rejected for another.
 * Keys: newest → created_at, price → price_minor; `id` breaks ties so paging is stable.
 */
const cursorSchema = z.object({
  sort: z.enum(['relevance', 'popular', 'newest', 'price_asc', 'price_desc', 'discount']),
  key: z.union([z.string(), z.number()]),
  id: z.string(),
});
type Cursor = z.infer<typeof cursorSchema>;

export function encodeCursor(cursor: Cursor): string {
  return JSON.stringify(cursor);
}

function decodeCursor(cursor: string | undefined, sort: ProductSort): Cursor | undefined {
  if (!cursor) return undefined;
  try {
    const parsed = cursorSchema.parse(JSON.parse(cursor));
    if (parsed.sort !== sort) throw new Error('sort mismatch');
    return parsed;
  } catch {
    throw new RangeError('Invalid pagination cursor');
  }
}

/** Discount in basis points (whole numbers, so keyset paging is exact). Mirrored in `discountBasisPoints`. */
const DISCOUNT_SQL =
  '(CASE WHEN COALESCE(p.mrp_minor, 0) > p.price_minor THEN (p.mrp_minor - p.price_minor) * 10000 / p.mrp_minor ELSE 0 END)';

/** Keyset orderings. `relevance` is separate: it pages by offset (see listProducts). */
const ORDER: Record<
  Exclude<ProductSort, 'relevance'>,
  { column: string; direction: 'ASC' | 'DESC' }
> = {
  newest: { column: 'p.created_at', direction: 'DESC' },
  popular: { column: 'p.rating_count', direction: 'DESC' },
  discount: { column: DISCOUNT_SQL, direction: 'DESC' },
  price_asc: { column: 'p.price_minor', direction: 'ASC' },
  price_desc: { column: 'p.price_minor', direction: 'DESC' },
};

export function discountBasisPoints(priceMinor: number, mrpMinor: number | null): number {
  return mrpMinor !== null && mrpMinor > priceMinor
    ? Math.trunc(((mrpMinor - priceMinor) * 10000) / mrpMinor)
    : 0;
}

/** Rating thresholds offered as "4★ & above" chips. */
const RATING_THRESHOLDS = [4, 3] as const;

const VISIBLE_STOCK =
  'EXISTS (SELECT 1 FROM product_variants sv WHERE sv.product_id = p.id AND sv.stock > 0)';

/**
 * Search matching: every word must appear in the title, the brand name or the category name
 * (case-insensitive, wildcards literal). Needs the `sellers s` join; categories via sub-select.
 */
function searchClause(search: string): { sql: string; params: SqlValue[] } {
  const words = search.split(/\s+/).filter(Boolean).slice(0, 6);
  const params: SqlValue[] = [];
  const parts = words.map(word => {
    const like = `%${escapeLike(word)}%`;
    params.push(like, like, like);
    return `(p.title LIKE ? ESCAPE '\\' OR s.display_name LIKE ? ESCAPE '\\'
          OR EXISTS (SELECT 1 FROM categories c WHERE c.id = p.category_id AND c.name LIKE ? ESCAPE '\\'))`;
  });
  return { sql: parts.join(' AND '), params };
}

/** Category and/or search the facets are counted within (other filters are ignored). */
function facetScope(scope: FacetScope): { sql: string; params: SqlValue[] } {
  const parts: string[] = [];
  const params: SqlValue[] = [];
  if (scope.categoryId) {
    parts.push('p.category_id = ?');
    params.push(scope.categoryId);
  }
  const search = scope.search?.trim().slice(0, MAX_SEARCH_LENGTH);
  if (search) {
    const match = searchClause(search);
    if (match.sql) {
      parts.push(match.sql);
      params.push(...match.params);
    }
  }
  return { sql: parts.map(part => `AND ${part}`).join(' '), params };
}

/** Best-match rank (0 = title equals the search, 3 = anywhere else); ties fall back to newest. */
function relevanceRank(search: string): { sql: string; params: SqlValue[] } {
  const q = escapeLike(search.toLowerCase());
  return {
    sql: `(CASE WHEN lower(p.title) = ? THEN 0
                WHEN lower(p.title) LIKE ? ESCAPE '\\' THEN 1
                WHEN lower(p.title) LIKE ? ESCAPE '\\' THEN 2
                ELSE 3 END)`,
    params: [search.toLowerCase(), `${q}%`, `% ${q}%`],
  };
}

const MAX_FILTER_VALUES = 20;
const SUGGEST_PRODUCTS = 5;
const SUGGEST_REFS = 3;
const MAX_SUMMARY_IDS = 500;

/** Columns of a ProductSummary; callers append WHERE/ORDER. Visibility is always the caller's job. */
const SUMMARY_SELECT = `SELECT p.id, p.title, p.category_id, p.seller_id, s.display_name AS seller_name,
        p.price_minor, p.mrp_minor, p.rating_avg, p.rating_count, p.currency, p.created_at,
        (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY position LIMIT 1) AS thumbnail_url,
        (SELECT sum(stock) FROM product_variants v WHERE v.product_id = p.id) AS total_stock
   FROM products p
   JOIN sellers s ON s.id = p.seller_id`;

function toSummary(row: z.infer<typeof summaryRow>): ProductSummary {
  return {
    id: row.id,
    title: row.title,
    categoryId: row.category_id,
    sellerId: row.seller_id,
    sellerName: row.seller_name,
    price: money(row.price_minor, row.currency),
    mrp: money(Math.max(row.mrp_minor ?? row.price_minor, row.price_minor), row.currency),
    rating: { average: row.rating_avg, count: row.rating_count },
    thumbnailUrl: row.thumbnail_url,
    inStock: (row.total_stock ?? 0) > 0,
  };
}

/** Escapes LIKE wildcards so user input is matched literally. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, char => `\\${char}`);
}

function cursorKey(
  sort: ProductSort,
  last: z.infer<typeof summaryRow>,
  nextOffset: number,
): string | number {
  switch (sort) {
    case 'relevance':
      return nextOffset;
    case 'newest':
      return last.created_at;
    case 'popular':
      return last.rating_count;
    case 'discount':
      return discountBasisPoints(last.price_minor, last.mrp_minor);
    default:
      return last.price_minor;
  }
}

export function createSqliteCatalogRepository(
  getDb: () => Promise<SqlDatabase>,
): CatalogRepository {
  return {
    async listCategories() {
      const db = await getDb();
      const { rows } = await db.execute(
        'SELECT id, slug, name FROM categories ORDER BY position, name',
      );
      return rows.map(row => categoryRow.parse(row));
    },

    async listProducts(query) {
      const db = await getDb();
      if (!Number.isFinite(query.limit)) {
        throw new RangeError('Page limit must be a finite number');
      }
      const limit = Math.min(Math.max(Math.trunc(query.limit), 1), MAX_LIMIT);
      const search = query.search?.trim().slice(0, MAX_SEARCH_LENGTH);
      const sort: ProductSort = query.sort ?? (search ? 'relevance' : 'newest');
      if (sort === 'relevance' && !search) {
        throw new RangeError('Sort by relevance needs a search text');
      }
      const cursor = decodeCursor(query.cursor, sort);
      const where: string[] = [VISIBLE];
      const params: SqlValue[] = [];

      if (query.categoryId) {
        where.push('p.category_id = ?');
        params.push(query.categoryId);
      }
      if (search) {
        const match = searchClause(search);
        if (match.sql) {
          where.push(match.sql);
          params.push(...match.params);
        }
      }
      if (query.minRating !== undefined) {
        where.push('p.rating_count > 0 AND p.rating_avg >= ?');
        params.push(query.minRating);
      }
      if (query.inStock) where.push(VISIBLE_STOCK);
      const sizes = (query.sizes ?? []).slice(0, MAX_FILTER_VALUES);
      const colours = (query.colours ?? []).slice(0, MAX_FILTER_VALUES);
      if (sizes.length || colours.length) {
        // ONE in-stock variant must satisfy both (size AND colour) — "M in Black", not "M" + "Black".
        const conditions = ['v.product_id = p.id', 'v.stock > 0'];
        if (sizes.length) {
          conditions.push(`v.size IN (${sizes.map(() => '?').join(', ')})`);
          params.push(...sizes);
        }
        if (colours.length) {
          conditions.push(`v.colour IN (${colours.map(() => '?').join(', ')})`);
          params.push(...colours);
        }
        where.push(`EXISTS (SELECT 1 FROM product_variants v WHERE ${conditions.join(' AND ')})`);
      }
      const brands = (query.brands ?? []).slice(0, MAX_FILTER_VALUES);
      if (brands.length) {
        where.push(`p.seller_id IN (${brands.map(() => '?').join(', ')})`);
        params.push(...brands);
      }
      if (query.minPriceMinor !== undefined) {
        where.push('p.price_minor >= ?');
        params.push(Math.trunc(query.minPriceMinor));
      }
      if (query.maxPriceMinor !== undefined) {
        where.push('p.price_minor <= ?');
        params.push(Math.trunc(query.maxPriceMinor));
      }
      let orderSql: string;
      let orderParams: SqlValue[] = [];
      let offset = 0;
      if (sort === 'relevance') {
        // Rank depends on the text, so this order pages by offset (fine: the local catalogue is small).
        const rank = relevanceRank(search ?? '');
        orderSql = `${rank.sql} ASC, p.created_at DESC, p.id DESC`;
        orderParams = rank.params;
        offset = cursor ? Number(cursor.key) : 0;
      } else {
        const order = ORDER[sort];
        if (cursor) {
          const op = order.direction === 'DESC' ? '<' : '>';
          where.push(`(${order.column} ${op} ? OR (${order.column} = ? AND p.id ${op} ?))`);
          params.push(cursor.key, cursor.key, cursor.id);
        }
        // Column/direction come from the fixed ORDER table (never from input); values are bound.
        orderSql = `${order.column} ${order.direction}, p.id ${order.direction}`;
      }
      params.push(...orderParams, limit + 1, offset); // one extra row tells whether another page exists

      const { rows } = await db.execute(
        `${SUMMARY_SELECT}
          WHERE ${where.join(' AND ')}
          ORDER BY ${orderSql}
          LIMIT ? OFFSET ?`,
        params,
      );

      const parsed = rows.map(row => summaryRow.parse(row));
      const pageRows = parsed.slice(0, limit);
      const last = pageRows[pageRows.length - 1];
      const items = pageRows.map(toSummary);
      return {
        items,
        nextCursor:
          parsed.length > limit && last
            ? encodeCursor({ sort, key: cursorKey(sort, last, offset + limit), id: last.id })
            : undefined,
      };
    },

    async getSummaries(ids) {
      const wanted = [...new Set(ids)].slice(0, MAX_SUMMARY_IDS);
      if (wanted.length === 0) return [];
      const db = await getDb();
      const { rows } = await db.execute(
        `${SUMMARY_SELECT} WHERE ${VISIBLE} AND p.id IN (${wanted.map(() => '?').join(', ')})`,
        wanted,
      );
      const byId = new Map(rows.map(row => summaryRow.parse(row)).map(r => [r.id, toSummary(r)]));
      // Keep the caller's order; silently drop products that are no longer visible.
      return wanted.flatMap(id => byId.get(id) ?? []);
    },

    async listFacets(scope = {}) {
      const db = await getDb();
      const { sql: scopeSql, params: scopeParams } = facetScope(scope);
      const productFrom = 'FROM products p JOIN sellers s ON s.id = p.seller_id';
      const variantFrom = `FROM product_variants v JOIN products p ON p.id = v.product_id
             JOIN sellers s ON s.id = p.seller_id`;
      const [sizes, colours, range, brands, ratings, stock] = await Promise.all([
        db.execute(
          `SELECT v.size AS value, count(DISTINCT p.id) AS n ${variantFrom}
            WHERE ${VISIBLE} ${scopeSql} AND v.stock > 0 GROUP BY v.size`,
          scopeParams,
        ),
        db.execute(
          `SELECT v.colour AS value, count(DISTINCT p.id) AS n ${variantFrom}
            WHERE ${VISIBLE} ${scopeSql} AND v.stock > 0 GROUP BY v.colour ORDER BY v.colour`,
          scopeParams,
        ),
        db.execute(
          `SELECT min(p.price_minor) AS min_price, max(p.price_minor) AS max_price
             ${productFrom} WHERE ${VISIBLE} ${scopeSql}`,
          scopeParams,
        ),
        db.execute(
          `SELECT s.id AS id, s.display_name AS name, count(*) AS n
             ${productFrom} WHERE ${VISIBLE} ${scopeSql} GROUP BY s.id, s.display_name
            ORDER BY s.display_name`,
          scopeParams,
        ),
        db.execute(
          `SELECT ${RATING_THRESHOLDS.map(
            t =>
              `coalesce(sum(CASE WHEN p.rating_count > 0 AND p.rating_avg >= ${t} THEN 1 ELSE 0 END), 0) AS r${t}`,
          ).join(', ')}
             ${productFrom} WHERE ${VISIBLE} ${scopeSql}`,
          scopeParams,
        ),
        db.execute(
          `SELECT count(*) AS n ${productFrom} WHERE ${VISIBLE} ${scopeSql} AND ${VISIBLE_STOCK}`,
          scopeParams,
        ),
      ]);
      const counted = z.object({ value: z.string(), n: z.number().int() });
      const brandRow = z.object({ id: z.string(), name: z.string(), n: z.number().int() });
      const rangeRow = z
        .object({ min_price: z.number().nullable(), max_price: z.number().nullable() })
        .parse(range.rows[0] ?? {});
      const ratingRow = z.record(z.string(), z.number()).parse(ratings.rows[0] ?? {});
      return {
        sizes: sizes.rows
          .map(r => counted.parse(r))
          .map(r => ({ value: r.value, count: r.n }))
          .sort((a, b) => compareSizes(a.value, b.value)),
        colours: colours.rows.map(r => counted.parse(r)).map(r => ({ value: r.value, count: r.n })),
        brands: brands.rows
          .map(r => brandRow.parse(r))
          .map(r => ({ id: r.id, name: r.name, count: r.n })),
        priceRange:
          rangeRow.min_price !== null && rangeRow.max_price !== null
            ? { minMinor: rangeRow.min_price, maxMinor: rangeRow.max_price }
            : null,
        ratings: RATING_THRESHOLDS.map(t => ({ minRating: t, count: ratingRow[`r${t}`] ?? 0 })),
        inStockCount: z
          .number()
          .int()
          .parse(stock.rows[0]?.n ?? 0),
      };
    },

    async suggest(rawQuery) {
      const db = await getDb();
      const q = rawQuery.trim().slice(0, MAX_SEARCH_LENGTH);
      if (q.length < 2) throw new RangeError('Suggestions need at least 2 characters');
      const like = `%${escapeLike(q)}%`;
      const prefix = `${escapeLike(q)}%`;
      const [products, categories, brands] = await Promise.all([
        db.execute(
          `SELECT p.id, p.title,
                  (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY position LIMIT 1) AS thumbnail_url
             FROM products p JOIN sellers s ON s.id = p.seller_id
            WHERE ${VISIBLE} AND p.title LIKE ? ESCAPE '\\'
            ORDER BY (CASE WHEN p.title LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END), p.rating_count DESC, p.id
            LIMIT ${SUGGEST_PRODUCTS}`,
          [like, prefix],
        ),
        db.execute(
          `SELECT id, name FROM categories WHERE name LIKE ? ESCAPE '\\' ORDER BY position, name LIMIT ${SUGGEST_REFS}`,
          [like],
        ),
        db.execute(
          `SELECT DISTINCT s.id AS id, s.display_name AS name
             FROM products p JOIN sellers s ON s.id = p.seller_id
            WHERE ${VISIBLE} AND s.display_name LIKE ? ESCAPE '\\'
            ORDER BY s.display_name LIMIT ${SUGGEST_REFS}`,
          [like],
        ),
      ]);
      const productRow = z.object({
        id: z.string(),
        title: z.string(),
        thumbnail_url: z.string().nullable(),
      });
      const ref = z.object({ id: z.string(), name: z.string() });
      const result = {
        products: products.rows
          .map(r => productRow.parse(r))
          .map(r => ({ id: r.id, title: r.title, thumbnailUrl: r.thumbnail_url })),
        categories: categories.rows.map(r => ref.parse(r)),
        brands: brands.rows.map(r => ref.parse(r)),
      };
      if (result.products.length || result.categories.length || result.brands.length) return result;

      // Nothing matched: look for the closest known words (titles, categories, brands).
      const vocabulary = await db.execute(
        `SELECT p.title AS text FROM products p JOIN sellers s ON s.id = p.seller_id WHERE ${VISIBLE}
         UNION SELECT name FROM categories
         UNION SELECT s.display_name FROM sellers s WHERE s.status = 'approved'`,
      );
      const words = vocabulary.rows.flatMap(r =>
        tokenize(z.object({ text: z.string() }).parse(r).text),
      );
      const suggestion = didYouMean(q, words);
      return suggestion ? { ...result, didYouMean: suggestion } : result;
    },

    async getProduct(id) {
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT p.id, p.title, p.description, p.category_id, p.seller_id, s.display_name AS seller_name,
                p.price_minor, p.mrp_minor, p.rating_avg, p.rating_count, p.currency, p.created_at
           FROM products p
           JOIN sellers s ON s.id = p.seller_id
          WHERE p.id = ? AND ${VISIBLE}`,
        [id],
      );
      const first = rows[0];
      if (!first) {
        return null;
      }
      const row = detailRow.parse(first);
      const [images, variants] = await Promise.all([
        db.execute('SELECT url FROM product_images WHERE product_id = ? ORDER BY position', [id]),
        db.execute(
          'SELECT id, size, colour, sku, price_minor, stock FROM product_variants WHERE product_id = ? ORDER BY rowid',
          [id],
        ),
      ]);
      const product: Product = {
        id: row.id,
        title: row.title,
        description: row.description,
        categoryId: row.category_id,
        sellerId: row.seller_id,
        sellerName: row.seller_name,
        price: money(row.price_minor, row.currency),
        mrp: money(Math.max(row.mrp_minor ?? row.price_minor, row.price_minor), row.currency),
        rating: { average: row.rating_avg, count: row.rating_count },
        createdAt: row.created_at,
        imageUrls: images.rows.map(image => z.object({ url: z.string() }).parse(image).url),
        variants: variants.rows.map(raw => {
          const variant = variantRow.parse(raw);
          return {
            id: variant.id,
            size: variant.size,
            colour: variant.colour,
            sku: variant.sku,
            stock: variant.stock,
            price: money(variant.price_minor ?? row.price_minor, row.currency),
          };
        }),
      };
      return product;
    },
  };
}
