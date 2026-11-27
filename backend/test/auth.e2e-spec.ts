import type { INestApplication } from '@nestjs/common';

import type { PrismaService } from '../src/prisma.service';
import { bearer, BUYER, createApp, http, resetDatabase, signIn } from './helpers';

describe('auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
  });
  afterAll(() => app.close());

  it('signs an existing number in with the code and returns the user with server permissions', async () => {
    const session = await signIn(app, BUYER);
    expect(session.user.permissions).toEqual(['wishlist:use', 'cart:use', 'orders:view', 'seller:apply']);
    const me = await http(app).get('/v1/me').set(bearer(session.tokens.accessToken)).expect(200);
    expect(me.body.phone).toBe(BUYER);
  });

  it('never stores the code in plain text', async () => {
    const otp = await http(app).post('/v1/auth/otp').send({ phone: '+919800000010' }).expect(200);
    const row = await prisma.otpChallenge.findUniqueOrThrow({ where: { id: otp.body.challengeId } });
    expect(row.codeHmac).not.toContain(otp.body.devCode);
    expect(row.codeHmac).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects malformed and non-Indian-mobile numbers', async () => {
    for (const phone of ['9000000001', '+91500000000', '+9190000', 'abc']) {
      const res = await http(app).post('/v1/auth/otp').send({ phone }).expect(400);
      expect(res.body).toEqual({ code: 'invalid_phone' });
    }
  });

  it('enforces the resend cooldown', async () => {
    await http(app).post('/v1/auth/otp').send({ phone: '+919800000011' }).expect(200);
    const again = await http(app).post('/v1/auth/otp').send({ phone: '+919800000011' }).expect(429);
    expect(again.body.code).toBe('otp_rate_limited');
    expect(again.body.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('locks a challenge after 5 wrong codes, even if the right code comes next', async () => {
    const otp = await http(app).post('/v1/auth/otp').send({ phone: '+919800000012' }).expect(200);
    const wrong = otp.body.devCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) {
      const res = await http(app).post('/v1/auth/otp/verify').send({ challengeId: otp.body.challengeId, code: wrong });
      expect(res.body.code).toBe('otp_invalid');
    }
    const fifth = await http(app).post('/v1/auth/otp/verify').send({ challengeId: otp.body.challengeId, code: wrong });
    expect(fifth.body.code).toBe('otp_attempts_exceeded');
    const right = await http(app)
      .post('/v1/auth/otp/verify')
      .send({ challengeId: otp.body.challengeId, code: otp.body.devCode });
    expect(right.body.code).toBe('otp_attempts_exceeded');
  });

  it('a new number needs a name; registration token is single-use', async () => {
    const otp = await http(app).post('/v1/auth/otp').send({ phone: '+919800000013' }).expect(200);
    const verify = await http(app)
      .post('/v1/auth/otp/verify')
      .send({ challengeId: otp.body.challengeId, code: otp.body.devCode })
      .expect(200);
    expect(verify.body.status).toBe('profile_required');
    const bad = await http(app)
      .post('/v1/auth/register')
      .send({ registrationToken: verify.body.registrationToken, displayName: 'A‮b' });
    expect(bad.body.code).toBe('invalid_name');
    const done = await http(app)
      .post('/v1/auth/register')
      .send({ registrationToken: verify.body.registrationToken, displayName: '  New   Person ' })
      .expect(200);
    expect(done.body.user.displayName).toBe('New Person');
    const reused = await http(app)
      .post('/v1/auth/register')
      .send({ registrationToken: verify.body.registrationToken, displayName: 'Someone Else' });
    expect(reused.body.code).toBe('registration_expired');
  });

  it('rotates refresh tokens and revokes the whole sign-in when an old one is replayed', async () => {
    const session = await signIn(app, BUYER);
    const first = await http(app).post('/v1/auth/refresh').send({ refreshToken: session.tokens.refreshToken }).expect(200);
    expect(first.body.tokens.refreshToken).not.toBe(session.tokens.refreshToken);

    // Replay of the retired token outside the grace window = theft: revoke the family.
    await prisma.session.updateMany({
      where: { rotatedAt: { not: null } },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });
    await http(app).post('/v1/auth/refresh').send({ refreshToken: session.tokens.refreshToken }).expect(401);
    await http(app).post('/v1/auth/refresh').send({ refreshToken: first.body.tokens.refreshToken }).expect(401);
    await http(app).get('/v1/me').set(bearer(first.body.tokens.accessToken)).expect(401);
  });

  it('sign-out invalidates access immediately', async () => {
    const session = await signIn(app, BUYER);
    await http(app).post('/v1/auth/logout').send({ refreshToken: session.tokens.refreshToken }).expect(204);
    await http(app).get('/v1/me').set(bearer(session.tokens.accessToken)).expect(401);
    await http(app).post('/v1/auth/logout').send({ refreshToken: session.tokens.refreshToken }).expect(204);
  });

  it('rejects missing, forged and admin tokens on user routes', async () => {
    await http(app).get('/v1/me').expect(401);
    await http(app).get('/v1/me').set(bearer('not.a.jwt')).expect(401);
    const admin = await http(app)
      .post('/v1/admin/login')
      .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
      .expect(200);
    await http(app).get('/v1/me').set(bearer(admin.body.accessToken)).expect(401);
  });

  it('seller application: allowed once, store name validated', async () => {
    const session = await signIn(app, BUYER);
    const auth = bearer(session.tokens.accessToken);
    expect((await http(app).post('/v1/seller/application').set(auth).send({ storeName: 'x' })).body.code).toBe('invalid_name');
    const applied = await http(app).post('/v1/seller/application').set(auth).send({ storeName: 'Asha Styles' }).expect(200);
    expect(applied.body.seller).toMatchObject({ storeName: 'Asha Styles', status: 'pending' });
    expect(applied.body.permissions).not.toContain('seller:apply');
    expect((await http(app).post('/v1/seller/application').set(auth).send({ storeName: 'Again' })).body.code).toBe('not_allowed');
  });
});

describe('auth for browsers (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDatabase(prisma);
  });
  afterAll(() => app.close());

  it('keeps the refresh token in an httpOnly cookie, never in the body, and refreshes from it', async () => {
    await prisma.otpChallenge.deleteMany({ where: { phone: BUYER } });
    const otp = await http(app).post('/v1/auth/otp').send({ phone: BUYER }).expect(200);
    const verify = await http(app)
      .post('/v1/auth/otp/verify')
      .set('X-Client', 'web')
      .send({ challengeId: otp.body.challengeId, code: otp.body.devCode })
      .expect(200);
    expect(verify.body.tokens.refreshToken).toBeUndefined();
    const cookie = String(verify.headers['set-cookie']);
    expect(cookie).toMatch(/brandapp_rt=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/v1\/auth/);

    const jar = cookie.split(';')[0]!;
    const refreshed = await http(app).post('/v1/auth/refresh').set('X-Client', 'web').set('Cookie', jar).expect(200);
    expect(refreshed.body.tokens.accessToken).toBeTruthy();
    expect(refreshed.body.tokens.refreshToken).toBeUndefined();

    // Without the X-Client header the cookie is ignored (no ambient-credential refresh from other clients).
    await http(app).post('/v1/auth/refresh').set('Cookie', String(refreshed.headers['set-cookie']).split(';')[0]!).expect(401);

    const out = await http(app)
      .post('/v1/auth/logout')
      .set('X-Client', 'web')
      .set('Cookie', String(refreshed.headers['set-cookie']).split(';')[0]!)
      .expect(204);
    expect(String(out.headers['set-cookie'])).toMatch(/brandapp_rt=;/);
    await http(app).get('/v1/me').set(bearer(refreshed.body.tokens.accessToken)).expect(401);
  });
});
