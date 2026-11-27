import type { INestApplication } from '@nestjs/common';

import type { PrismaService } from '../src/prisma.service';
import { bearer, createApp, http, PENDING, resetDatabase, signIn } from './helpers';

describe('admin + app-config (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
  });
  afterAll(() => app.close());

  const adminLogin = async () =>
    (
      await http(app)
        .post('/v1/admin/login')
        .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
        .expect(200)
    ).body.accessToken as string;

  it('refuses wrong admin credentials and user tokens', async () => {
    await http(app).post('/v1/admin/login').send({ email: process.env.ADMIN_EMAIL, password: 'wrong-password!' }).expect(403);
    const user = await signIn(app, PENDING);
    await http(app).get('/v1/admin/seller-applications').set(bearer(user.tokens.accessToken)).expect(403);
  });

  it('approves a pending seller; the user gets seller permissions on the next /me', async () => {
    const token = await adminLogin();
    const pending = await http(app).get('/v1/admin/seller-applications').query({ status: 'pending' }).set(bearer(token)).expect(200);
    const entry = pending.body.find((row: { phone: string }) => row.phone === PENDING);
    expect(entry).toBeDefined();
    await http(app)
      .post(`/v1/admin/seller-applications/${entry.userId}/decision`)
      .set(bearer(token))
      .send({ decision: 'approved', note: 'Docs checked' })
      .expect(204);
    const user = await signIn(app, PENDING);
    expect(user.user.permissions).toContain('seller:manage-products');
    const seller = await prisma.seller.findUniqueOrThrow({ where: { userId: entry.userId } });
    expect(seller.decisionNote).toBe('Docs checked');
  });

  it('serves the app config with an ETag', async () => {
    const first = await http(app).get('/v1/app-config').expect(200);
    expect(first.body.schemaVersion).toBe(2);
    await http(app).get('/v1/app-config').set('If-None-Match', first.headers.etag as string).expect(304);
  });

  it('health check', async () => {
    await http(app).get('/health').expect(200, { status: 'ok' });
  });
});
