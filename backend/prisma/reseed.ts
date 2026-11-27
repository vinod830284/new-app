import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';
import { seed } from './seed';

/**
 * Empties the DEVELOPMENT database and re-seeds the demo data. Used before mobile end-to-end runs
 * (BrandApp `npm run e2e` with DATA_SOURCE=api) so every run starts from the same state.
 * Refuses anything but a local `*_dev` database.
 */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL ?? '';
  const parsed = new URL(url);
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_dev')) {
    throw new Error(`Refusing to wipe ${parsed.hostname}${parsed.pathname}: only a local *_dev database`);
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE order_items, orders, cart_items, wishlist_items, addresses,
      product_images, product_variants, products, categories, sessions, registration_tokens, otp_challenges,
      sellers, users RESTART IDENTITY CASCADE`);
  } finally {
    await prisma.$disconnect();
  }
  await seed(url);
}

main()
  .then(() => process.stdout.write('Development database reset to the demo data.\n'))
  .catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
