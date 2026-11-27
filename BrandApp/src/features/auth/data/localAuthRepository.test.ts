import type { SqlDatabase } from '@/core/database/types';
import { createSeededDatabase, DEMO, signInDemo } from '@/test/seededDatabase';

import { AuthError } from '../model/errors';
import {
  createLocalAuthRepository,
  MAX_CODES_PER_HOUR,
  MAX_VERIFY_ATTEMPTS,
  OTP_TTL_MS,
  REGISTRATION_TTL_MS,
  RESEND_COOLDOWN_MS,
  SESSION_TTL_MS,
} from './localAuthRepository';

let db: SqlDatabase;
let clock = new Date('2026-11-18T10:00:00.000Z');
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};
const repo = (exposeCode = true) =>
  createLocalAuthRepository(async () => db, { now: () => clock, exposeCode });
const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (error: unknown) => (error instanceof AuthError ? error.code : String(error)),
  );
const NEW_NUMBER = '+919812345678';
const wrong = (devCode: string) => String((Number(devCode) + 1) % 1_000_000).padStart(6, '0');

beforeEach(async () => {
  db = await createSeededDatabase();
  clock = new Date('2026-11-18T10:00:00.000Z');
});

describe('requestOtp', () => {
  it('sends a 6-digit code; only its hash is stored', async () => {
    const challenge = await repo().requestOtp({ phone: DEMO.buyer.phone });
    expect(challenge).toMatchObject({ phone: DEMO.buyer.phone, codeLength: 6 });
    expect(challenge.devCode).toMatch(/^\d{6}$/);
    const { rows } = await db.execute('SELECT code_hash FROM otp_challenges');
    expect(JSON.stringify(rows)).not.toContain(challenge.devCode);
  });

  it('never exposes the code unless asked to (release builds)', async () => {
    const challenge = await repo(false).requestOtp({ phone: DEMO.buyer.phone });
    expect(challenge.devCode).toBeUndefined();
  });

  it('gives identical responses for known and unknown numbers (no enumeration)', async () => {
    const known = await repo().requestOtp({ phone: DEMO.buyer.phone });
    const unknown = await repo().requestOtp({ phone: NEW_NUMBER });
    const shape = (c: object) => Object.keys(c).sort();
    expect(shape(known)).toEqual(shape(unknown));
  });

  it('rejects malformed numbers', async () => {
    for (const phone of ['9000000001', '+0123', "+91' OR 1=1", '']) {
      expect(await code(repo().requestOtp({ phone }))).toBe('invalid_phone');
    }
  });

  it('enforces the resend cooldown and an hourly cap', async () => {
    await repo().requestOtp({ phone: DEMO.buyer.phone });
    expect(await code(repo().requestOtp({ phone: DEMO.buyer.phone }))).toBe('otp_rate_limited');
    for (let i = 1; i < MAX_CODES_PER_HOUR; i++) {
      advance(RESEND_COOLDOWN_MS);
      await repo().requestOtp({ phone: DEMO.buyer.phone });
    }
    advance(RESEND_COOLDOWN_MS);
    expect(await code(repo().requestOtp({ phone: DEMO.buyer.phone }))).toBe('otp_rate_limited');
    advance(60 * 60_000);
    expect(await code(repo().requestOtp({ phone: DEMO.buyer.phone }))).toBe('resolved');
  });

  it('parallel requests cannot bypass the cooldown (atomic limit check)', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () => code(repo().requestOtp({ phone: DEMO.buyer.phone }))),
    );
    expect(results.filter(r => r === 'resolved')).toHaveLength(1);
    expect(results.filter(r => r === 'otp_rate_limited')).toHaveLength(5);
  });

  it('only canonical numbers: no second account via a leading 0 after +91', async () => {
    for (const phone of ['+9109000000001', '+915000000001', '+91900000000']) {
      expect(await code(repo().requestOtp({ phone }))).toBe('invalid_phone');
    }
  });

  it('a new code supersedes the previous one', async () => {
    const first = await repo().requestOtp({ phone: DEMO.buyer.phone });
    advance(RESEND_COOLDOWN_MS);
    await repo().requestOtp({ phone: DEMO.buyer.phone });
    expect(
      await code(repo().verifyOtp({ challengeId: first.challengeId, code: first.devCode! })),
    ).toBe('otp_expired');
  });
});

describe('verifyOtp', () => {
  it('signs an EXISTING number in to its account (never a second account)', async () => {
    const { user, tokens } = await signInDemo(db, 'seller', () => clock);
    expect(user).toMatchObject({ id: DEMO.seller.id, phone: DEMO.seller.phone });
    expect(user.permissions).toEqual(
      expect.arrayContaining(['wishlist:use', 'seller:dashboard', 'seller:manage-products']),
    );
    expect(tokens.refreshToken).toMatch(/^[0-9a-f]{64}$/);
    const { rows } = await db.execute('SELECT count(*) AS n FROM users WHERE phone = ?', [
      DEMO.seller.phone,
    ]);
    expect(rows[0]?.n).toBe(1);
  });

  it('a NEW number gets a registration ticket, then an account with that number', async () => {
    const challenge = await repo().requestOtp({ phone: NEW_NUMBER });
    const result = await repo().verifyOtp({
      challengeId: challenge.challengeId,
      code: challenge.devCode!,
    });
    expect(result.status).toBe('profile_required');
    if (result.status !== 'profile_required') return;

    const { user } = await repo().completeRegistration({
      registrationToken: result.registrationToken,
      displayName: '  Priya   Sharma ',
    });
    expect(user).toMatchObject({ phone: NEW_NUMBER, displayName: 'Priya Sharma' });
    expect(user.permissions).toEqual(['wishlist:use', 'cart:use', 'orders:view', 'seller:apply']);

    // The ticket is single use.
    expect(
      await code(
        repo().completeRegistration({
          registrationToken: result.registrationToken,
          displayName: 'Again',
        }),
      ),
    ).toBe('registration_expired');

    // Signing in again with the same number reaches the same account.
    advance(RESEND_COOLDOWN_MS);
    const again = await repo().requestOtp({ phone: NEW_NUMBER });
    const second = await repo().verifyOtp({ challengeId: again.challengeId, code: again.devCode! });
    expect(second.status === 'signed_in' && second.user.id).toBe(user.id);
  });

  it('a ticket redeemed after the number was registered elsewhere joins that account', async () => {
    const tickets: string[] = [];
    for (let i = 0; i < 2; i++) {
      advance(RESEND_COOLDOWN_MS);
      const c = await repo().requestOtp({ phone: NEW_NUMBER });
      const r = await repo().verifyOtp({ challengeId: c.challengeId, code: c.devCode! });
      if (r.status === 'profile_required') tickets.push(r.registrationToken);
    }
    const first = await repo().completeRegistration({
      registrationToken: tickets[0]!,
      displayName: 'A B',
    });
    const second = await repo().completeRegistration({
      registrationToken: tickets[1]!,
      displayName: 'C D',
    });
    expect(second.user.id).toBe(first.user.id);
    const { rows } = await db.execute('SELECT count(*) AS n FROM users WHERE phone = ?', [
      NEW_NUMBER,
    ]);
    expect(rows[0]?.n).toBe(1);
  });

  it('wrong codes count atomically and burn the challenge after the limit', async () => {
    const challenge = await repo().requestOtp({ phone: DEMO.buyer.phone });
    const bad = wrong(challenge.devCode!);
    const results = await Promise.all(
      Array.from({ length: MAX_VERIFY_ATTEMPTS + 2 }, () =>
        code(repo().verifyOtp({ challengeId: challenge.challengeId, code: bad })),
      ),
    );
    expect(results.filter(r => r === 'otp_attempts_exceeded').length).toBeGreaterThanOrEqual(2);
    // Even the right code no longer works.
    expect(
      await code(
        repo().verifyOtp({ challengeId: challenge.challengeId, code: challenge.devCode! }),
      ),
    ).toBe('otp_attempts_exceeded');
  });

  it('codes expire and are single use', async () => {
    const challenge = await repo().requestOtp({ phone: DEMO.buyer.phone });
    const input = { challengeId: challenge.challengeId, code: challenge.devCode! };
    advance(OTP_TTL_MS);
    expect(await code(repo().verifyOtp(input))).toBe('otp_expired');

    advance(RESEND_COOLDOWN_MS);
    const fresh = await repo().requestOtp({ phone: DEMO.buyer.phone });
    const ok = { challengeId: fresh.challengeId, code: fresh.devCode! };
    expect(await code(repo().verifyOtp(ok))).toBe('resolved');
    expect(await code(repo().verifyOtp(ok))).toBe('otp_expired');
  });

  it('rejects unknown challenges and malformed codes', async () => {
    expect(await code(repo().verifyOtp({ challengeId: 'otp_nope', code: '123456' }))).toBe(
      'otp_invalid',
    );
    const challenge = await repo().requestOtp({ phone: DEMO.buyer.phone });
    expect(
      await code(repo().verifyOtp({ challengeId: challenge.challengeId, code: "1' OR '1'='1" })),
    ).toBe('otp_invalid');
  });

  it('registration tickets expire and names are validated', async () => {
    const challenge = await repo().requestOtp({ phone: NEW_NUMBER });
    const result = await repo().verifyOtp({
      challengeId: challenge.challengeId,
      code: challenge.devCode!,
    });
    if (result.status !== 'profile_required') throw new Error('expected a ticket');
    expect(
      await code(
        repo().completeRegistration({
          registrationToken: result.registrationToken,
          displayName: ' ',
        }),
      ),
    ).toBe('invalid_name');
    advance(REGISTRATION_TTL_MS);
    expect(
      await code(
        repo().completeRegistration({
          registrationToken: result.registrationToken,
          displayName: 'Valid Name',
        }),
      ),
    ).toBe('registration_expired');
  });
});

describe('sessions', () => {
  it('rotates the refresh token on resume; the old token stops working', async () => {
    const { tokens } = await signInDemo(db, 'buyer', () => clock);
    const resumed = await repo().resumeSession(tokens.refreshToken);
    expect(resumed.tokens.refreshToken).not.toBe(tokens.refreshToken);
    expect(await code(repo().resumeSession(resumed.tokens.refreshToken))).toBe('resolved');
  });

  it('treats replay of a rotated token as theft and revokes every session of that user', async () => {
    const { tokens } = await signInDemo(db, 'buyer', () => clock);
    const resumed = await repo().resumeSession(tokens.refreshToken);
    expect(await code(repo().resumeSession(tokens.refreshToken))).toBe('session_invalid');
    expect(await code(repo().resumeSession(resumed.tokens.refreshToken))).toBe('session_invalid');
  });

  it('lets exactly one of two concurrent resumes with the same token win', async () => {
    const { tokens } = await signInDemo(db, 'buyer', () => clock);
    const results = await Promise.all([
      code(repo().resumeSession(tokens.refreshToken)),
      code(repo().resumeSession(tokens.refreshToken)),
    ]);
    expect(results.sort()).toEqual(['resolved', 'session_invalid']);
  });

  it('expires sessions and revokes them on sign-out', async () => {
    const first = await signInDemo(db, 'buyer', () => clock);
    advance(SESSION_TTL_MS);
    expect(await code(repo().resumeSession(first.tokens.refreshToken))).toBe('session_invalid');
    advance(RESEND_COOLDOWN_MS);
    const second = await signInDemo(db, 'buyer', () => clock);
    await repo().signOut(second.tokens.refreshToken);
    expect(await code(repo().resumeSession(second.tokens.refreshToken))).toBe('session_invalid');
  });

  it('purges expired sessions and long-revoked ones, keeping live ones', async () => {
    const live = await signInDemo(db, 'buyer', () => clock);
    advance(RESEND_COOLDOWN_MS);
    const old = await signInDemo(db, 'buyer', () => clock);
    await repo().signOut(old.tokens.refreshToken); // revoked now
    expect(await repo().purgeSessions()).toBe(0); // revoked recently: kept for reuse detection
    advance(31 * 24 * 60 * 60_000); // past the revoked cutoff AND past expiry of both
    expect(await repo().purgeSessions()).toBe(2);
    expect(await code(repo().resumeSession(live.tokens.refreshToken))).toBe('session_invalid');
  });

  it('never stores tokens in plain text', async () => {
    const { tokens } = await signInDemo(db, 'buyer', () => clock);
    const { rows } = await db.execute('SELECT * FROM sessions');
    expect(JSON.stringify(rows)).not.toContain(tokens.refreshToken);
  });
});

describe('seller application', () => {
  it('validates the store name on the server', async () => {
    const { user } = await signInDemo(db, 'buyer', () => clock);
    for (const name of ['', ' ', 'x', 'y'.repeat(61), 'Indigo\u202ETHREADS']) {
      expect(await code(repo().applyForSeller(user.id, name))).toBe('invalid_name');
    }
    expect((await repo().applyForSeller(user.id, '  Asha   Studio ')).seller?.storeName).toBe(
      'Asha Studio',
    );
  });

  it('apply → pending → approved / rejected → apply again; permissions follow', async () => {
    const { user } = await signInDemo(db, 'buyer', () => clock);
    const pending = await repo().applyForSeller(user.id, 'Asha Studio');
    expect(pending.seller).toMatchObject({ storeName: 'Asha Studio', status: 'pending' });
    expect(pending.permissions).not.toContain('seller:apply');
    expect(await code(repo().applyForSeller(user.id, 'Again'))).toBe('not_allowed');

    const rejected = await repo().decideSellerApplication(user.id, 'rejected');
    expect(rejected.permissions).toContain('seller:apply');
    await repo().applyForSeller(user.id, 'Asha Studio 2');
    const approved = await repo().decideSellerApplication(user.id, 'approved');
    expect(approved.permissions).toEqual(expect.arrayContaining(['seller:dashboard']));
  });
});
