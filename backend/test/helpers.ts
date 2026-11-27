import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma.service';
import { seed } from '../prisma/seed';

export const BUYER = '+919000000001';
export const SELLER = '+919000000002';
export const PENDING = '+919000000003';

export async function createApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** Empty every table and re-seed the demo data (each suite starts from the same state). */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE order_items, orders, cart_items, wishlist_items, addresses,
    product_images, product_variants, products, categories, sessions, registration_tokens, otp_challenges,
    sellers, users RESTART IDENTITY CASCADE`);
  await seed(process.env.DATABASE_URL);
}

export const http = (app: INestApplication) => request(app.getHttpServer());

/** Full OTP sign-in for an existing number. */
export async function signIn(app: INestApplication, phone: string) {
  // Tests sign the same number in many times: clear earlier codes so the 30 s resend cooldown
  // (tested on its own in auth.e2e-spec) doesn't apply.
  await app.get(PrismaService).otpChallenge.deleteMany({ where: { phone } });
  const otp = await http(app).post('/v1/auth/otp').send({ phone }).expect(200);
  const verify = await http(app)
    .post('/v1/auth/otp/verify')
    .send({ challengeId: otp.body.challengeId, code: otp.body.devCode })
    .expect(200);
  if (verify.body.status !== 'signed_in') throw new Error(`expected signed_in, got ${verify.body.status}`);
  return verify.body as {
    user: { id: string; permissions: string[] };
    tokens: { accessToken: string; refreshToken: string };
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
