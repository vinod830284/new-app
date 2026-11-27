import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';
import { buildSeed, DEMO_ACCOUNTS, SEED_SELLERS } from './seed-data';

/** Idempotent: safe to run again (upserts by id). Development and test databases only. */
export async function seed(databaseUrl = process.env.DATABASE_URL): Promise<void> {
  if (!databaseUrl) throw new Error('DATABASE_URL missing');
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed dummy data in production');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const data = buildSeed();
    await prisma.$transaction(
      async tx => {
        for (const account of DEMO_ACCOUNTS) {
          await tx.user.upsert({
            where: { id: account.id },
            create: { id: account.id, phone: account.phone, displayName: account.displayName, createdAt: data.createdAt },
            update: {},
          });
        }
        for (const seller of SEED_SELLERS) {
          const owner = DEMO_ACCOUNTS.find(account => account.sellerId === seller.id);
          await tx.seller.upsert({
            where: { id: seller.id },
            create: {
              id: seller.id,
              displayName: seller.name,
              status: seller.status,
              userId: owner?.id ?? null,
              appliedAt: data.createdAt,
            },
            update: {},
          });
        }
        await tx.category.createMany({ data: data.categories, skipDuplicates: true });
        await tx.product.createMany({ data: data.products, skipDuplicates: true });
        // Databases seeded before commerce v1: add MRP + ratings to the seeded products.
        for (const p of data.products) {
          await tx.product.updateMany({
            where: { id: p.id },
            data: { mrpMinor: p.mrpMinor, ratingAvg: p.ratingAvg, ratingCount: p.ratingCount },
          });
        }
        await tx.productImage.createMany({ data: data.images, skipDuplicates: true });
        await tx.productVariant.createMany({ data: data.variants, skipDuplicates: true });
      },
      { timeout: 60_000 },
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  seed()
    .then(() => process.stdout.write('Seeded BrandApp demo data.\n'))
    .catch(error => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(1);
    });
}
