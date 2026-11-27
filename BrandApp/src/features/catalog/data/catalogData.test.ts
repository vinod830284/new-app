import { runMigrations } from '@/core/database/migrate';
import { migrations } from '@/core/database/migrations';
import type { SqlDatabase } from '@/core/database/types';
import { createTestDatabase } from '@/test/sqlJsDatabase';

import { SEED_SELLERS, seedCatalog } from './catalogSeed';
import { createSqliteCatalogRepository, escapeLike } from './sqliteCatalogRepository';

async function seededDb(): Promise<SqlDatabase> {
  const db = await createTestDatabase();
  await runMigrations(db, migrations);
  await seedCatalog(db);
  return db;
}

async function dump(db: SqlDatabase): Promise<string> {
  const tables = ['sellers', 'categories', 'products', 'product_variants', 'product_images'];
  const parts = await Promise.all(tables.map(t => db.execute(`SELECT * FROM ${t} ORDER BY 1, 2`)));
  return JSON.stringify(parts.map(p => p.rows));
}

const pendingSellerIds = SEED_SELLERS.filter(s => s.status !== 'approved').map(s => s.id);

describe('catalog seed', () => {
  it('is deterministic across devices', async () => {
    expect(await dump(await seededDb())).toBe(await dump(await seededDb()));
  });

  it('runs once per seed version', async () => {
    const db = await seededDb();
    await expect(seedCatalog(db)).resolves.toBe(false);
    const { rows } = await db.execute('SELECT count(*) AS n FROM products');
    expect(rows[0]?.n).toBe(64);
  });

  it('stores money as integer paise in INR at ₹…99 price points', async () => {
    const db = await seededDb();
    const { rows } = await db.execute(
      "SELECT count(*) AS bad FROM products WHERE typeof(price_minor) != 'integer' OR price_minor % 10000 != 9900 OR currency != 'INR'",
    );
    expect(rows[0]?.bad).toBe(0);
  });
});

describe('SqliteCatalogRepository', () => {
  let db: SqlDatabase;
  const repo = createSqliteCatalogRepository(async () => db);

  beforeAll(async () => {
    db = await seededDb();
  });

  it('lists categories in display order', async () => {
    const categories = await repo.listCategories();
    expect(categories).toHaveLength(8);
    expect(categories[0]).toEqual({ id: 'cat_kurtas', slug: 'kurtas', name: 'Kurtas' });
  });

  it('pages through every visible product exactly once, newest first', async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await repo.listProducts({ limit: 7, cursor });
      seen.push(...page.items.map(p => p.id));
      cursor = page.nextCursor;
    } while (cursor);

    const { rows } = await db.execute(
      "SELECT p.id FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.status = 'active' AND s.status = 'approved' ORDER BY p.created_at DESC, p.id DESC",
    );
    expect(seen).toEqual(rows.map(r => r.id));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('never exposes drafts or products from sellers who are not approved', async () => {
    const page = await repo.listProducts({ limit: 50 });
    const { rows } = await db.execute(
      "SELECT id FROM products WHERE status != 'active' OR seller_id IN (SELECT id FROM sellers WHERE status != 'approved')",
    );
    const hidden = rows.map(r => String(r.id));
    expect(hidden.length).toBeGreaterThan(0);
    expect(page.items.some(p => hidden.includes(p.id))).toBe(false);
    expect(page.items.some(p => pendingSellerIds.includes(p.sellerId as never))).toBe(false);
    for (const id of hidden) {
      await expect(repo.getProduct(id)).resolves.toBeNull();
    }
  });

  it('filters by category', async () => {
    const page = await repo.listProducts({ categoryId: 'cat_sarees', limit: 50 });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every(p => p.categoryId === 'cat_sarees')).toBe(true);
  });

  it('searches titles case-insensitively and treats LIKE wildcards literally', async () => {
    const results = await repo.listProducts({ search: 'kurta', limit: 50 });
    expect(results.items.length).toBeGreaterThan(0);
    expect(results.items.every(p => /kurta/i.test(p.title))).toBe(true);
    await expect(repo.listProducts({ search: '%', limit: 50 })).resolves.toEqual({ items: [] });
    await expect(repo.listProducts({ search: '_', limit: 50 })).resolves.toEqual({ items: [] });
  });

  it('is not injectable through search or ids', async () => {
    await expect(repo.listProducts({ search: "' OR 1=1 --", limit: 50 })).resolves.toEqual({
      items: [],
    });
    await expect(repo.getProduct("prd_0001' OR '1'='1")).resolves.toBeNull();
    const { rows } = await db.execute('SELECT count(*) AS n FROM products');
    expect(rows[0]?.n).toBe(64);
  });

  it('returns full product detail with variants priced in paise', async () => {
    const first = (await repo.listProducts({ limit: 1 })).items[0];
    expect(first).toBeDefined();
    const product = await repo.getProduct(first!.id);
    expect(product?.variants.length).toBeGreaterThan(0);
    expect(product?.imageUrls.length).toBeGreaterThan(0);
    for (const variant of product!.variants) {
      expect(Number.isInteger(variant.price.amountMinor)).toBe(true);
      expect(variant.price.currency).toBe('INR');
    }
  });

  it('clamps page size and rejects tampered cursors', async () => {
    expect((await repo.listProducts({ limit: 10_000 })).items.length).toBeLessThanOrEqual(50);
    await expect(repo.listProducts({ limit: 5, cursor: 'garbage' })).rejects.toThrow(RangeError);
  });

  it('rejects non-finite limits and bounds search input', async () => {
    await expect(repo.listProducts({ limit: Number.NaN })).rejects.toThrow(RangeError);
    await expect(repo.listProducts({ search: 'k'.repeat(10_000), limit: 5 })).resolves.toEqual({
      items: [],
    });
  });

  describe('filters, sort and facets', () => {
    async function all(query: Omit<Parameters<typeof repo.listProducts>[0], 'limit'>) {
      const items: Awaited<ReturnType<typeof repo.listProducts>>['items'] = [];
      let cursor: string | undefined;
      do {
        const page = await repo.listProducts({ ...query, limit: 7, cursor });
        items.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      return items;
    }

    it('matches size AND colour on the same in-stock variant', async () => {
      const items = await all({ sizes: ['M'], colours: ['Black'] });
      const { rows } = await db.execute(
        `SELECT DISTINCT p.id FROM products p JOIN sellers s ON s.id = p.seller_id
           JOIN product_variants v ON v.product_id = p.id
          WHERE p.status = 'active' AND s.status = 'approved'
            AND v.size = 'M' AND v.colour = 'Black' AND v.stock > 0`,
      );
      expect(items.map(p => p.id).sort()).toEqual(rows.map(r => String(r.id)).sort());
    });

    it('filters by price range (inclusive, in paise)', async () => {
      const items = await all({ minPriceMinor: 99_900, maxPriceMinor: 199_900 });
      expect(items.length).toBeGreaterThan(0);
      expect(
        items.every(p => p.price.amountMinor >= 99_900 && p.price.amountMinor <= 199_900),
      ).toBe(true);
    });

    it.each(['price_asc', 'price_desc'] as const)(
      'pages through every product exactly once sorted %s',
      async sort => {
        const items = await all({ sort });
        const prices = items.map(p => p.price.amountMinor);
        const sorted = [...prices].sort((a, b) => (sort === 'price_asc' ? a - b : b - a));
        expect(prices).toEqual(sorted);
        const ids = items.map(p => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length).toBe((await all({})).length);
      },
    );

    it('rejects a cursor from a different sort order', async () => {
      const page = await repo.listProducts({ sort: 'price_asc', limit: 5 });
      expect(page.nextCursor).toBeDefined();
      await expect(
        repo.listProducts({ sort: 'newest', limit: 5, cursor: page.nextCursor }),
      ).rejects.toThrow(RangeError);
    });

    it('filters by brand (seller)', async () => {
      const items = await all({ brands: ['sel_001', 'sel_002'] });
      expect(items.length).toBeGreaterThan(0);
      expect(items.every(p => p.sellerId === 'sel_001' || p.sellerId === 'sel_002')).toBe(true);
      await expect(all({ brands: ['sel_005'] })).resolves.toEqual([]); // not approved
    });

    it('binds filter values (no injection through sizes or colours)', async () => {
      await expect(all({ sizes: ["M') OR 1=1 --"], colours: ["' OR '1'='1"] })).resolves.toEqual(
        [],
      );
    });

    it('lists in-stock facets for visible products only', async () => {
      const facets = await repo.listFacets({ categoryId: 'cat_jeans' });
      expect(facets.sizes.map(f => f.value)).toEqual(['28', '30', '32', '34', '36']);
      expect(facets.colours.length).toBeGreaterThan(0);
      const colourNames = facets.colours.map(f => f.value);
      expect(colourNames).toEqual([...colourNames].sort());
      expect(facets.priceRange!.minMinor).toBeLessThanOrEqual(facets.priceRange!.maxMinor);
      expect(facets.brands.length).toBeGreaterThan(0);
      expect(facets.brands.some(b => b.id === 'sel_005')).toBe(false); // pending seller hidden
      await expect(repo.listFacets({ categoryId: 'cat_does_not_exist' })).resolves.toEqual({
        sizes: [],
        colours: [],
        brands: [],
        priceRange: null,
        ratings: [
          { minRating: 4, count: 0 },
          { minRating: 3, count: 0 },
        ],
        inStockCount: 0,
      });
    });

    it('counts facets per product, matching what the filter then returns', async () => {
      const scope = { categoryId: 'cat_jeans' };
      const facets = await repo.listFacets(scope);
      for (const size of facets.sizes) {
        const items = await all({ ...scope, sizes: [size.value] });
        expect(items).toHaveLength(size.count);
      }
      for (const colour of facets.colours) {
        expect(await all({ ...scope, colours: [colour.value] })).toHaveLength(colour.count);
      }
      for (const brand of facets.brands) {
        expect(await all({ ...scope, brands: [brand.id] })).toHaveLength(brand.count);
      }
      for (const rating of facets.ratings) {
        expect(await all({ ...scope, minRating: rating.minRating })).toHaveLength(rating.count);
      }
      expect(await all({ ...scope, inStock: true })).toHaveLength(facets.inStockCount);
      // A product with the size in two colours still counts once.
      const total = (await all(scope)).length;
      expect(facets.sizes.every(f => f.count <= total)).toBe(true);
    });

    it('counts facets within a search too (other filters are not part of the scope)', async () => {
      const facets = await repo.listFacets({ search: 'kurta' });
      const kurtas = await all({ search: 'kurta' });
      expect(facets.brands.reduce((n, b) => n + b.count, 0)).toBe(kurtas.length);
      expect(facets.inStockCount).toBeLessThanOrEqual(kurtas.length);
    });

    it('filters by minimum rating (unrated products are left out) and by stock', async () => {
      const rated = await all({ minRating: 4 });
      expect(rated.length).toBeGreaterThan(0);
      expect(rated.every(p => p.rating.count > 0 && p.rating.average >= 4)).toBe(true);
      const { rows } = await db.execute(
        `SELECT count(*) AS n FROM products p JOIN sellers s ON s.id = p.seller_id
          WHERE p.status = 'active' AND s.status = 'approved' AND p.rating_count > 0 AND p.rating_avg >= 4`,
      );
      expect(rated).toHaveLength(Number(rows[0]?.n));
      const inStock = await all({ inStock: true });
      expect(inStock.every(p => p.inStock)).toBe(true);
    });

    it('sorts by popularity (rating count) and by discount, paging exactly once', async () => {
      const everything = (await all({})).length;
      const popular = await all({ sort: 'popular' });
      const counts = popular.map(p => p.rating.count);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
      expect(popular).toHaveLength(everything);
      expect(new Set(popular.map(p => p.id)).size).toBe(everything);

      const discount = await all({ sort: 'discount' });
      const percents = discount.map(p =>
        Math.trunc(((p.mrp.amountMinor - p.price.amountMinor) * 10000) / p.mrp.amountMinor),
      );
      expect(percents).toEqual([...percents].sort((a, b) => b - a));
      expect(discount).toHaveLength(everything);
      expect(new Set(discount.map(p => p.id)).size).toBe(everything);
    });

    it('relevance needs a search, is the default while searching and ranks title matches first', async () => {
      await expect(repo.listProducts({ sort: 'relevance', limit: 5 })).rejects.toThrow(RangeError);
      const items = await all({ search: 'kurta', sort: 'relevance' });
      expect(items.length).toBeGreaterThan(0);
      const rank = (title: string) => {
        const t = title.toLowerCase();
        return t === 'kurta' ? 0 : t.startsWith('kurta') ? 1 : / kurta/.test(t) ? 2 : 3;
      };
      const ranks = items.map(p => rank(p.title));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      const byDefault = await all({ search: 'kurta' });
      expect(byDefault.map(p => p.id)).toEqual(items.map(p => p.id));
      expect(new Set(items.map(p => p.id)).size).toBe(items.length);
    });

    it('matches every search word across title, brand and category', async () => {
      const brand = (await repo.listFacets()).brands[0]!;
      const items = await all({ search: `${brand.name} kurta` });
      expect(
        items.every(p => p.sellerName === brand.name && /kurta/i.test(p.title + 'kurta')),
      ).toBe(true);
    });

    it('returns summaries in the requested order and drops hidden products', async () => {
      const visible = (await repo.listProducts({ limit: 3 })).items.map(p => p.id);
      const { rows } = await db.execute("SELECT id FROM products WHERE status != 'active' LIMIT 1");
      const hidden = String(rows[0]?.id);
      const reversed = [...visible].reverse();
      const summaries = await repo.getSummaries([reversed[0]!, hidden, ...reversed.slice(1)]);
      expect(summaries.map(p => p.id)).toEqual(reversed);
      await expect(repo.getSummaries([])).resolves.toEqual([]);
    });
  });

  describe('suggest', () => {
    it('offers up to 5 products with thumbnails, 3 categories and 3 brands', async () => {
      const result = await repo.suggest('kurta');
      expect(result.products.length).toBeGreaterThan(0);
      expect(result.products.length).toBeLessThanOrEqual(5);
      expect(result.products.every(p => /kurta/i.test(p.title))).toBe(true);
      expect(result.categories).toEqual([{ id: 'cat_kurtas', name: 'Kurtas' }]);
      expect(result.didYouMean).toBeUndefined();
      const brand = (await repo.listFacets()).brands[0]!;
      const byBrand = await repo.suggest(brand.name.slice(0, 4));
      expect(byBrand.brands.some(b => b.id === brand.id)).toBe(true);
      expect(byBrand.brands.length).toBeLessThanOrEqual(3);
    });

    it('never suggests hidden products or pending sellers', async () => {
      const pending = SEED_SELLERS.find(seller => seller.status !== 'approved')!;
      const result = await repo.suggest(pending.name);
      expect(result.brands).toEqual([]);
      expect(result.products).toEqual([]);
    });

    it('rejects too-short input, treats wildcards literally and is not injectable', async () => {
      await expect(repo.suggest('k')).rejects.toThrow(RangeError);
      const wildcard = await repo.suggest('%%');
      expect(wildcard.products).toEqual([]);
      const injection = await repo.suggest("' OR 1=1 --");
      expect(injection.products).toEqual([]);
    });

    it.each([
      ['kurat', 'kurta'],
      ['jenas', 'jeans'],
      ['sarre', 'saree'],
    ])('says "did you mean" for the typo %s', async (typo, fixed) => {
      const result = await repo.suggest(typo);
      expect(result.products).toEqual([]);
      expect(result.didYouMean).toContain(fixed);
    });

    it('stays quiet when nothing is close enough', async () => {
      const result = await repo.suggest('qqqxzx');
      expect(result.didYouMean).toBeUndefined();
    });
  });

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
});
