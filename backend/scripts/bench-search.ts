/**
 * Search benchmark: bulk-inserts ~50k synthetic products into brandapp_test ONLY, measures p95 latency over real
 * HTTP for search / suggest / facets, then removes what it inserted. Run: npm run bench:search
 */
import 'dotenv/config';

import { Test } from '@nestjs/testing';

import { seed } from '../prisma/seed';

const ROWS = Number(process.env.BENCH_ROWS ?? 50_000);
const RUNS = 60;
const PREFIX = 'bench_';

async function main(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? '';
  if (!/\/brandapp_test(\?|$)/.test(url)) throw new Error('Refusing to run: TEST_DATABASE_URL must be brandapp_test');
  process.env.DATABASE_URL = url;
  process.env.NODE_ENV = 'test';

  const { AppModule } = await import('../src/app.module');
  const { configureApp } = await import('../src/configure-app');
  const { PrismaService } = await import('../src/prisma.service');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  await app.listen(0);
  const prisma = app.get(PrismaService);
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;

  try {
    await prisma.$executeRawUnsafe(`DELETE FROM products WHERE id LIKE '${PREFIX}%'`);
    await seed(url); // real categories/sellers to attach synthetic products to
    process.stdout.write(`Inserting ${ROWS} products into brandapp_test...\n`);
    await prisma.$executeRawUnsafe(`
      WITH w AS (SELECT
        ARRAY['Indigo','Teal','Mustard','Maroon','Ivory','Rust','Sage','Navy','Olive','Coral','Black','White'] AS colours,
        ARRAY['Cotton','Linen','Silk Blend','Rayon','Khadi','Chanderi','Modal','Denim','Wool','Velvet'] AS fabrics,
        ARRAY['Kurta','Shirt','Jeans','Saree','Jacket','Dress','Ethnic Set','Trousers','Skirt','Dupatta'] AS kinds,
        ARRAY['soft','breathable','festive','casual','everyday','tailored','handwoven','lightweight','premium','classic','printed','relaxed','fit','summer','winter','wedding','office','travel'] AS words)
      INSERT INTO products (id, seller_id, category_id, title, description, price_minor, mrp_minor, rating_avg, rating_count, currency, status, created_at, updated_at)
      SELECT '${PREFIX}' || g,
        (SELECT id FROM sellers WHERE status = 'approved' ORDER BY id OFFSET (g % 3) LIMIT 1),
        (SELECT id FROM categories ORDER BY position OFFSET (g % 8) LIMIT 1),
        w.colours[1 + (g * 7) % 12] || ' ' || w.fabrics[1 + (g * 3) % 10] || ' ' || w.kinds[1 + (g * 11) % 10] || ' ' || (g % 977),
        (SELECT string_agg(w.words[1 + ((g * k) % 18)], ' ') FROM generate_series(1, 25) k),
        (50000 + (g * 37) % 450000), (50000 + (g * 37) % 450000) + (g * 13) % 200000,
        round((1 + (g % 40) / 10.0)::numeric, 1), (g * 31) % 5000, 'INR', 'active', now() - (g || ' seconds')::interval, now()
      FROM generate_series(1, ${ROWS}) g, w`);
    await prisma.$executeRawUnsafe(`
      INSERT INTO product_variants (id, product_id, size, colour, sku, stock)
      SELECT '${PREFIX}v' || p.n || '_' || s.i, '${PREFIX}' || p.n, (ARRAY['S','M','L','XL'])[s.i], 'Blue', '${PREFIX}sku' || p.n || '_' || s.i, (p.n + s.i) % 5
      FROM generate_series(1, ${ROWS}) p(n), generate_series(1, 2) s(i)`);
    await prisma.$executeRawUnsafe(`
      INSERT INTO product_images (product_id, position, url)
      SELECT '${PREFIX}' || g, 0, 'https://picsum.photos/seed/' || g || '/600/800' FROM generate_series(1, ${ROWS}) g`);
    await prisma.$executeRawUnsafe('ANALYZE products');
    await prisma.$executeRawUnsafe('ANALYZE product_variants');

    const get = async (path: string) => {
      const res = await fetch(base + path).catch((e: Error) => { throw new Error(`${path}: ${String(e.cause)}`); });
      if (!res.ok) throw new Error(`${res.status} ${path}`);
      await res.json();
    };
    const cases: [string, string][] = [];
    for (const q of ['kurta', 'cotton', 'blue shirt', 'kurat', 'ind', 'cotton kurta festive']) {
      for (const sort of ['relevance', 'popular', 'discount', 'price_asc', 'newest']) {
        cases.push([`search "${q}" sort=${sort}`, `/v1/products?limit=20&search=${encodeURIComponent(q)}&sort=${sort}`]);
      }
    }
    cases.push(['search "kurta" minRating=4 inStock', '/v1/products?limit=20&search=kurta&minRating=4&inStock=true']);
    cases.push(['list sort=popular (no search)', '/v1/products?limit=20&sort=popular']);
    cases.push(['list sort=discount (no search)', '/v1/products?limit=20&sort=discount']);
    for (const q of ['kurta', 'cotton']) cases.push([`facets search "${q}"`, `/v1/catalog/facets?search=${q}`]);
    cases.push(['facets (all)', '/v1/catalog/facets']);
    for (const q of ['ku', 'kur', 'indi', 'jens', 'kurat', 'zzzz']) cases.push([`suggest "${q}"`, `/v1/search/suggest?q=${q}`]);

    const rows: string[] = [];
    let worstSearch = 0;
    let worstSuggest = 0;
    for (const [name, path] of cases) {
      await get(path);
      const times: number[] = [];
      for (let i = 0; i < RUNS; i++) {
        const t = process.hrtime.bigint();
        await get(path);
        times.push(Number(process.hrtime.bigint() - t) / 1e6);
      }
      times.sort((a, b) => a - b);
      const p95 = times[Math.ceil(times.length * 0.95) - 1] ?? 0;
      const p50 = times[Math.floor(times.length / 2)] ?? 0;
      if (path.startsWith('/v1/products') || path.startsWith('/v1/catalog')) worstSearch = Math.max(worstSearch, p95);
      if (path.startsWith('/v1/search')) worstSuggest = Math.max(worstSuggest, p95);
      rows.push(`${name.padEnd(46)} p50 ${p50.toFixed(1).padStart(7)} ms   p95 ${p95.toFixed(1).padStart(7)} ms`);
    }
    process.stdout.write(`\n${rows.join('\n')}\n\nworst p95: search/list/facets ${worstSearch.toFixed(1)} ms (target < 300), suggest ${worstSuggest.toFixed(1)} ms (target < 150)\n`);
  } finally {
    if (!process.env.BENCH_KEEP) {
      await prisma.$executeRawUnsafe(`DELETE FROM products WHERE id LIKE '${PREFIX}%'`);
      process.stdout.write('Removed synthetic products.\n');
    }
    await app.close();
  }
}

main().catch(error => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
