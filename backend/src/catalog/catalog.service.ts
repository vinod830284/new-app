import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { ApiError } from '../common/api-error';
import { money } from '../common/money';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';

/** Buyers only ever see active products of approved sellers. */
export const VISIBLE: Prisma.ProductWhereInput = { status: 'active', seller: { status: 'approved' } };

const MAX_FILTER_VALUES = 20;
const list = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform(value =>
    (Array.isArray(value) ? value : (value ?? '').split(','))
      .map(item => item.trim())
      .filter(Boolean)
      .slice(0, MAX_FILTER_VALUES),
  );

const SORTS = ['relevance', 'popular', 'newest', 'price_asc', 'price_desc', 'discount'] as const;
type Sort = (typeof SORTS)[number];

export const productQuerySchema = z
  .object({
    categoryId: z.string().max(100).optional(),
    search: z.string().max(100).optional(),
    sizes: list,
    colours: list,
    brands: list,
    minPriceMinor: z.coerce.number().int().min(0).optional(),
    maxPriceMinor: z.coerce.number().int().min(0).optional(),
    minRating: z.coerce.number().min(1).max(5).optional(),
    inStock: z.enum(['true', 'false']).optional().transform(value => value === 'true'),
    sort: z.enum(SORTS).optional(),
    limit: z.coerce.number().int().min(1).max(50),
    cursor: z.string().max(500).optional(),
  })
  .refine(query => query.sort !== 'relevance' || Boolean(query.search?.trim()))
  .transform(query => ({
    ...query,
    search: query.search?.trim() || undefined,
    sort: (query.sort ?? (query.search?.trim() ? 'relevance' : 'newest')) as Sort,
  }));
export type ProductQuery = z.output<typeof productQuerySchema>;

export const facetQuerySchema = z.object({
  categoryId: z.string().max(100).optional(),
  search: z
    .string()
    .max(100)
    .optional()
    .transform(value => value?.trim() || undefined),
});

export const suggestQuerySchema = z.object({ q: z.string().trim().min(2).max(100) });

const cursorSchema = z.object({
  sort: z.enum(SORTS),
  key: z.union([z.number(), z.string()]),
  id: z.string(),
});
type Cursor = z.infer<typeof cursorSchema>;

const encodeCursor = (cursor: Cursor) => Buffer.from(JSON.stringify(cursor)).toString('base64url');

function decodeCursor(raw: string | undefined, sort: Sort): Cursor | undefined {
  if (!raw) return undefined;
  try {
    const cursor = cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
    if (cursor.sort !== sort) throw new Error('sort mismatch');
    if (sort === 'newest' ? Number.isNaN(Date.parse(String(cursor.key))) || typeof cursor.key !== 'string' : typeof cursor.key !== 'number') {
      throw new Error('bad key');
    }
    return cursor;
  } catch {
    throw new ApiError('invalid');
  }
}

/** Trigram typo tolerance: a title word at least this similar to the query word matches. */
const WORD_SIMILARITY = 0.5;
const SET_THRESHOLD = Prisma.sql`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY)}, true)`;

const likeEscape = (value: string) => value.replace(/[\\%_]/g, char => `\\${char}`);

/**
 * A product matches when full text matches OR title is trigram-similar (typos) OR the title contains the text
 * (the original behaviour, still used for partial words such as "kur"). Alias `p` = products.
 */
function matchSql(q: string) {
  const trigram = q.length >= 3 ? Prisma.sql` OR ${q}::text <% p.title` : Prisma.empty;
  return Prisma.sql`(p.search_vector @@ websearch_to_tsquery('english', ${q}) OR p.title ILIKE ${`%${likeEscape(q)}%`}${trigram})`;
}

/** Higher = better match. Same expression everywhere so cursors stay exact. */
const scoreSql = (q: string) =>
  Prisma.sql`(ts_rank(p.search_vector, websearch_to_tsquery('english', ${q})) + word_similarity(${q}::text, p.title)
    + CASE WHEN p.title ILIKE ${`%${likeEscape(q)}%`} THEN 1 ELSE 0 END)::float8`;

interface Scope {
  categoryId?: string;
  search?: string;
  sizes?: string[];
  colours?: string[];
  brands?: string[];
  minPriceMinor?: number;
  maxPriceMinor?: number;
  minRating?: number;
  inStock?: boolean;
}

/** WHERE conditions (alias p = products, s = sellers): visible products plus the shopper's filters. */
function scopeConditions(scope: Scope): Prisma.Sql[] {
  const c: Prisma.Sql[] = [Prisma.sql`p.status = 'active'`, Prisma.sql`s.status = 'approved'`];
  if (scope.categoryId) c.push(Prisma.sql`p.category_id = ${scope.categoryId}`);
  if (scope.search) c.push(matchSql(scope.search));
  const sizes = scope.sizes ?? [];
  const colours = scope.colours ?? [];
  if (sizes.length || colours.length) {
    c.push(Prisma.sql`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id
      ${sizes.length ? Prisma.sql`AND v.size = ANY(${sizes}::text[])` : Prisma.empty}
      ${colours.length ? Prisma.sql`AND v.colour = ANY(${colours}::text[])` : Prisma.empty})`);
  }
  if (scope.brands?.length) c.push(Prisma.sql`p.seller_id = ANY(${scope.brands}::text[])`);
  if (scope.minPriceMinor !== undefined) c.push(Prisma.sql`p.price_minor >= ${scope.minPriceMinor}`);
  if (scope.maxPriceMinor !== undefined) c.push(Prisma.sql`p.price_minor <= ${scope.maxPriceMinor}`);
  if (scope.minRating !== undefined) c.push(Prisma.sql`p.rating_count > 0 AND p.rating_avg >= ${scope.minRating}`);
  if (scope.inStock) c.push(Prisma.sql`EXISTS (SELECT 1 FROM product_variants sv WHERE sv.product_id = p.id AND sv.stock > 0)`);
  return c;
}

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'];
const sizeRank = (size: string) => {
  const index = SIZE_ORDER.indexOf(size.toUpperCase());
  return index === -1 ? SIZE_ORDER.length : index;
};

const summaryInclude = {
  seller: { select: { displayName: true } },
  images: { orderBy: { position: 'asc' }, take: 1 },
  variants: { select: { stock: true } },
} satisfies Prisma.ProductInclude;

type SummaryRow = Prisma.ProductGetPayload<{ include: typeof summaryInclude }>;

export function toSummary(row: SummaryRow) {
  return {
    id: row.id,
    title: row.title,
    categoryId: row.categoryId,
    sellerId: row.sellerId,
    sellerName: row.seller.displayName,
    price: money(row.priceMinor, row.currency),
    mrp: money(Math.max(row.mrpMinor, row.priceMinor), row.currency),
    rating: { average: row.ratingAvg, count: row.ratingCount },
    thumbnailUrl: row.images[0]?.url ?? null,
    inStock: row.variants.some(variant => variant.stock > 0),
  };
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories() {
    return this.prisma.category.findMany({
      select: { id: true, slug: true, name: true },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
    });
  }

  /** Run a read-only raw query; with search, the trigram threshold is set for that transaction only. */
  private async query<T>(withSearch: boolean, query: Prisma.Sql): Promise<T[]> {
    if (!withSearch) return this.prisma.$queryRaw<T[]>(query);
    const [, rows] = await this.prisma.$transaction([this.prisma.$queryRaw(SET_THRESHOLD), this.prisma.$queryRaw<T[]>(query)]);
    return rows;
  }

  async listProducts(query: ProductQuery) {
    const conditions = scopeConditions(query);
    const cursor = decodeCursor(query.cursor, query.sort);
    const desc = query.sort !== 'price_asc';
    const dir = desc ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const op = desc ? Prisma.sql`<` : Prisma.sql`>`;
    const take = query.limit + 1;

    let ids: { id: string; key: number | string }[];
    if (query.sort === 'relevance') {
      // Rank is computed once in the inner query; the keyset (score, id) is applied on top of it.
      const after = cursor
        ? Prisma.sql`WHERE t.score < ${Number(cursor.key)}::float8 OR (t.score = ${Number(cursor.key)}::float8 AND t.id < ${cursor.id})`
        : Prisma.empty;
      ids = await this.query(
        true,
        Prisma.sql`SELECT t.id, t.score AS key FROM (
          SELECT p.id, ${scoreSql(query.search!)} AS score FROM products p JOIN sellers s ON s.id = p.seller_id
          WHERE ${Prisma.join(conditions, ' AND ')}) t ${after}
          ORDER BY t.score DESC, t.id DESC LIMIT ${take}`,
      );
    } else {
      const column = {
        newest: Prisma.sql`p.created_at`,
        price_asc: Prisma.sql`p.price_minor`,
        price_desc: Prisma.sql`p.price_minor`,
        popular: Prisma.sql`p.rating_count`,
        discount: Prisma.sql`p.discount_bps`,
      }[query.sort];
      // Timestamps travel as UTC text straight from SQL (no JS Date round trip, so the keyset is exact).
      const keyOut =
        query.sort === 'newest'
          ? Prisma.sql`to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
          : Prisma.sql`${column}`;
      if (cursor) {
        const key = query.sort === 'newest' ? Prisma.sql`${String(cursor.key)}::timestamptz` : Prisma.sql`${Number(cursor.key)}::int`;
        conditions.push(Prisma.sql`(${column} ${op} ${key} OR (${column} = ${key} AND p.id ${op} ${cursor.id}))`);
      }
      ids = await this.query(
        Boolean(query.search),
        Prisma.sql`SELECT p.id, ${keyOut} AS key FROM products p JOIN sellers s ON s.id = p.seller_id
          WHERE ${Prisma.join(conditions, ' AND ')} ORDER BY ${column} ${dir}, p.id ${dir} LIMIT ${take}`,
      );
    }

    const pageIds = ids.slice(0, query.limit);
    const rows = await this.prisma.product.findMany({ where: { id: { in: pageIds.map(row => row.id) } }, include: summaryInclude });
    const byId = new Map(rows.map(row => [row.id, row]));
    const page = pageIds.flatMap(({ id }) => (byId.has(id) ? [byId.get(id)!] : []));
    const lastRow = pageIds[pageIds.length - 1];
    const last = lastRow ? byId.get(lastRow.id) : undefined;
    if (ids.length <= query.limit || !last || !lastRow) return { items: page.map(toSummary) };
    const key = query.sort === 'newest' ? String(lastRow.key) : Number(lastRow.key);
    return { items: page.map(toSummary), nextCursor: encodeCursor({ sort: query.sort, key, id: last.id }) };
  }

  async getSummaries(ids: string[]) {
    const rows = await this.prisma.product.findMany({
      where: { AND: [VISIBLE, { id: { in: ids } }] },
      include: summaryInclude,
    });
    const byId = new Map(rows.map(row => [row.id, toSummary(row)]));
    return ids.flatMap(id => (byId.has(id) ? [byId.get(id)!] : []));
  }

  async listFacets(input: z.output<typeof facetQuerySchema>) {
    // Only category + search scope the counts; other filters are ignored so chips stay stable.
    const base = Prisma.sql`FROM products p JOIN sellers s ON s.id = p.seller_id WHERE ${Prisma.join(scopeConditions(input), ' AND ')}`;
    const withSearch = Boolean(input.search);
    const [sizes, colours, brands, range, ratings] = await Promise.all([
      this.query<{ value: string; count: number }>(
        withSearch,
        Prisma.sql`SELECT d.size AS value, COUNT(*)::int AS count FROM (SELECT DISTINCT v.product_id, v.size FROM product_variants v
          JOIN products p ON p.id = v.product_id JOIN sellers s ON s.id = p.seller_id
          WHERE ${Prisma.join(scopeConditions(input), ' AND ')}) d GROUP BY d.size`,
      ),
      this.query<{ value: string; count: number }>(
        withSearch,
        Prisma.sql`SELECT d.colour AS value, COUNT(*)::int AS count FROM (SELECT DISTINCT v.product_id, v.colour FROM product_variants v
          JOIN products p ON p.id = v.product_id JOIN sellers s ON s.id = p.seller_id
          WHERE ${Prisma.join(scopeConditions(input), ' AND ')}) d GROUP BY d.colour`,
      ),
      this.query<{ id: string; name: string; count: number }>(
        withSearch,
        Prisma.sql`SELECT s.id, s.display_name AS name, COUNT(*)::int AS count ${base} GROUP BY s.id, s.display_name ORDER BY s.display_name, s.id`,
      ),
      this.query<{ min: number | null; max: number | null }>(
        withSearch,
        Prisma.sql`SELECT MIN(p.price_minor)::int AS min, MAX(p.price_minor)::int AS max ${base}`,
      ),
      this.query<{ rated4: number; rated3: number; in_stock: number }>(
        withSearch,
        Prisma.sql`SELECT
          COUNT(*) FILTER (WHERE p.rating_count > 0 AND p.rating_avg >= 4)::int AS rated4,
          COUNT(*) FILTER (WHERE p.rating_count > 0 AND p.rating_avg >= 3)::int AS rated3,
          COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM product_variants sv WHERE sv.product_id = p.id AND sv.stock > 0))::int AS in_stock
          ${base}`,
      ),
    ]);
    const bounds = range[0];
    const totals = ratings[0];
    return {
      sizes: [...sizes].sort((a, b) => sizeRank(a.value) - sizeRank(b.value) || a.value.localeCompare(b.value)),
      colours: [...colours].sort((a, b) => a.value.localeCompare(b.value)),
      brands,
      priceRange:
        !bounds || bounds.min === null || bounds.max === null ? null : { minMinor: bounds.min, maxMinor: bounds.max },
      ratings: [
        { minRating: 4, count: totals?.rated4 ?? 0 },
        { minRating: 3, count: totals?.rated3 ?? 0 },
      ],
      inStockCount: totals?.in_stock ?? 0,
    };
  }

  // ---- search suggestions -------------------------------------------------------------------------------------

  private vocabulary?: { words: string[]; at: number };

  /** Words shoppers can type: product-title words, category names, brand names. Cached for a minute. */
  private async getVocabulary(): Promise<string[]> {
    if (this.vocabulary && Date.now() - this.vocabulary.at < 60_000) return this.vocabulary.words;
    const rows = await this.prisma.$queryRaw<{ word: string }[]>`
      SELECT DISTINCT word FROM (
        SELECT lower(w) AS word FROM products p JOIN sellers s ON s.id = p.seller_id,
          regexp_split_to_table(p.title, '[^[:alnum:]]+') w WHERE p.status = 'active' AND s.status = 'approved'
        UNION ALL SELECT lower(w) FROM categories, regexp_split_to_table(name, '[^[:alnum:]]+') w
        UNION ALL SELECT lower(w) FROM sellers, regexp_split_to_table(display_name, '[^[:alnum:]]+') w WHERE status = 'approved'
      ) v WHERE length(word) >= 3 LIMIT 20000`;
    const words = rows.map(row => row.word);
    this.vocabulary = { words, at: Date.now() };
    return words;
  }

  /** Closest vocabulary word for every unknown word in q (e.g. "kurat" gives "kurta"); undefined when nothing is close. */
  private async didYouMean(q: string): Promise<string | undefined> {
    const tokens = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const vocabulary = await this.getVocabulary();
    const known = new Set(vocabulary);
    let changed = false;
    const fixed: string[] = [];
    for (const token of tokens) {
      if (token.length < 3 || known.has(token) || vocabulary.some(word => word.startsWith(token))) {
        fixed.push(token);
        continue;
      }
      const [best] = await this.prisma.$queryRaw<{ word: string }[]>`
        SELECT w AS word FROM unnest(${vocabulary}::text[]) w WHERE similarity(w, ${token}) >= 0.3
        ORDER BY similarity(w, ${token}) DESC, w ASC LIMIT 1`;
      if (best) changed = true;
      fixed.push(best?.word ?? token);
    }
    return changed ? fixed.join(' ') : undefined;
  }

  async suggest(input: z.output<typeof suggestQuerySchema>) {
    const q = input.q;
    const like = `%${likeEscape(q)}%`;
    const trigram = q.length >= 3;
    const [, products, categories, brands] = await this.prisma.$transaction([
      this.prisma.$queryRaw(SET_THRESHOLD),
      this.prisma.$queryRaw<{ id: string; title: string; thumbnail_url: string | null; strict: boolean }[]>`
        SELECT p.id, p.title, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY i.position LIMIT 1) AS thumbnail_url,
          (p.title ILIKE ${like} OR p.search_vector @@ websearch_to_tsquery('english', ${q})) AS strict
        FROM products p JOIN sellers s ON s.id = p.seller_id
        WHERE p.status = 'active' AND s.status = 'approved' AND ${matchSql(q)}
        ORDER BY CASE WHEN p.title ILIKE ${`${likeEscape(q)}%`} THEN 0 WHEN p.title ILIKE ${`% ${likeEscape(q)}%`} THEN 1
                      WHEN p.title ILIKE ${like} THEN 2 ELSE 3 END,
                 word_similarity(${q}::text, p.title) DESC, p.id LIMIT 5`,
      this.prisma.$queryRaw<{ id: string; name: string; strict: boolean }[]>`
        SELECT c.id, c.name, (c.name ILIKE ${like}) AS strict FROM categories c
        WHERE c.name ILIKE ${like} ${trigram ? Prisma.sql`OR ${q}::text <% c.name` : Prisma.empty}
        ORDER BY (c.name ILIKE ${like}) DESC, word_similarity(${q}::text, c.name) DESC, c.position, c.id LIMIT 3`,
      this.prisma.$queryRaw<{ id: string; name: string; strict: boolean }[]>`
        SELECT s.id, s.display_name AS name, (s.display_name ILIKE ${like}) AS strict FROM sellers s
        WHERE s.status = 'approved' AND EXISTS (SELECT 1 FROM products p WHERE p.seller_id = s.id AND p.status = 'active')
          AND (s.display_name ILIKE ${like} ${trigram ? Prisma.sql`OR ${q}::text <% s.display_name` : Prisma.empty})
        ORDER BY (s.display_name ILIKE ${like}) DESC, word_similarity(${q}::text, s.display_name) DESC, s.display_name, s.id LIMIT 3`,
    ]);
    // "Matches nothing" = no exact/partial hit; fuzzy (typo) hits are still listed so the shopper sees results.
    const exact = [...products, ...categories, ...brands].some(row => row.strict);
    const didYouMean = exact ? undefined : await this.didYouMean(q);
    return {
      products: products.map(row => ({ id: row.id, title: row.title, thumbnailUrl: row.thumbnail_url })),
      categories: categories.map(row => ({ id: row.id, name: row.name })),
      brands: brands.map(row => ({ id: row.id, name: row.name })),
      ...(didYouMean ? { didYouMean } : {}),
    };
  }

  async getProduct(id: string) {
    const row = await this.prisma.product.findFirst({
      where: { AND: [VISIBLE, { id }] },
      include: {
        seller: { select: { displayName: true } },
        images: { orderBy: { position: 'asc' } },
        variants: { orderBy: [{ size: 'asc' }, { colour: 'asc' }] },
      },
    });
    if (!row) throw new ApiError('not_found');
    return {
      id: row.id,
      title: row.title,
      categoryId: row.categoryId,
      sellerId: row.sellerId,
      sellerName: row.seller.displayName,
      price: money(row.priceMinor, row.currency),
      mrp: money(Math.max(row.mrpMinor, row.priceMinor), row.currency),
      rating: { average: row.ratingAvg, count: row.ratingCount },
      description: row.description,
      imageUrls: row.images.map(image => image.url),
      variants: row.variants.map(variant => ({
        id: variant.id,
        size: variant.size,
        colour: variant.colour,
        sku: variant.sku,
        price: money(variant.priceMinor ?? row.priceMinor, row.currency),
        stock: variant.stock,
      })),
      createdAt: row.createdAt.toISOString(),
    };
  }
}
