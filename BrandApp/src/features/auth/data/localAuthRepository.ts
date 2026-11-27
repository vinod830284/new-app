import { z } from 'zod';

import type { SqlDatabase } from '@/core/database/types';

import type { AuthRepository } from '../model/authRepository';
import { AuthError } from '../model/errors';
import { generateOtp, hashOtp, OTP_LENGTH, verifyOtp } from '../model/otp';
import { permissionsFor } from '../model/permissions';
import { canonicalPhone } from '../model/phone';
import { hashToken, newId, newToken } from '../model/tokens';
import type { AuthResult, SellerStatus, User } from '../model/types';

/**
 * Local AuthRepository on the encrypted database: plays the part of the backend until NestJS exists.
 *
 * OTP rules (the backend must enforce the same):
 *  - codes: 6 digits, CSPRNG, stored as scrypt hashes, valid OTP_TTL_MS, single use
 *  - MAX_VERIFY_ATTEMPTS wrong codes burn the challenge (atomic counter: parallel guesses all count)
 *  - a new code supersedes older unused ones; RESEND_COOLDOWN_MS between codes,
 *    MAX_CODES_PER_HOUR per number
 *  - identical responses for known and unknown numbers (no account enumeration)
 *  - one account per number (UNIQUE phone): a known number always signs in to its account
 * Sessions: 256-bit refresh tokens stored as SHA-256, rotated on every resume; replaying a revoked
 * token revokes ALL of that user's sessions.
 */
export const OTP_TTL_MS = 5 * 60_000;
export const RESEND_COOLDOWN_MS = 30_000;
export const MAX_VERIFY_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;
export const REGISTRATION_TTL_MS = 10 * 60_000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60_000;
const NAME_MIN = 2;
const NAME_MAX = 60;

const userRow = z.object({
  id: z.string(),
  phone: z.string().nullable(),
  display_name: z.string(),
  seller_id: z.string().nullable(),
  seller_name: z.string().nullable(),
  seller_status: z.enum(['pending', 'approved', 'rejected', 'suspended']).nullable(),
});

const sessionRow = z.object({
  id: z.string(),
  user_id: z.string(),
  expires_at: z.string(),
  revoked_at: z.string().nullable(),
});

const challengeRow = z.object({
  id: z.string(),
  phone: z.string(),
  code_hash: z.string(),
  expires_at: z.string(),
  attempts: z.number().int(),
  consumed_at: z.string().nullable(),
  registration_expires_at: z.string().nullable(),
});

const USER_SELECT = `SELECT u.id, u.phone, u.display_name,
                            s.id AS seller_id, s.display_name AS seller_name, s.status AS seller_status
                       FROM users u LEFT JOIN sellers s ON s.user_id = u.id`;

function toUser(row: z.infer<typeof userRow>): User {
  const seller =
    row.seller_id && row.seller_name && row.seller_status
      ? { id: row.seller_id, storeName: row.seller_name, status: row.seller_status }
      : null;
  return {
    id: row.id,
    phone: row.phone ?? '',
    displayName: row.display_name,
    permissions: permissionsFor(seller),
    seller,
  };
}

export interface LocalAuthOptions {
  now?: () => Date;
  /** Return the code in the response (no SMS without a backend). Development builds only. */
  exposeCode?: boolean;
}

/**
 * Admin action, NOT part of the client contract (AuthRepository): on the backend this is an
 * admin-only endpoint in the web admin. Locally it backs the dev-only approve/reject buttons.
 */
export interface LocalDevAdmin {
  decideSellerApplication(
    userId: string,
    decision: Extract<SellerStatus, 'approved' | 'rejected'>,
  ): Promise<User>;
}

export function createLocalAuthRepository(
  getDb: () => Promise<SqlDatabase>,
  { now = () => new Date(), exposeCode = __DEV__ }: LocalAuthOptions = {},
): AuthRepository & LocalDevAdmin {
  async function findUser(where: 'u.id = ?' | 'u.phone = ?', value: string) {
    const db = await getDb();
    const { rows } = await db.execute(`${USER_SELECT} WHERE ${where}`, [value]);
    return rows[0] ? userRow.parse(rows[0]) : null;
  }

  async function requireUser(userId: string): Promise<User> {
    const row = await findUser('u.id = ?', userId);
    if (!row) throw new AuthError('session_invalid');
    return toUser(row);
  }

  async function createSession(userId: string): Promise<AuthResult['tokens']> {
    const db = await getDb();
    const refreshToken = newToken();
    const created = now();
    await db.execute(
      'INSERT INTO sessions (id, user_id, refresh_token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      [
        newId('ses'),
        userId,
        hashToken(refreshToken),
        created.toISOString(),
        new Date(created.getTime() + SESSION_TTL_MS).toISOString(),
      ],
    );
    return { accessToken: newToken(), refreshToken };
  }

  async function signInUser(userId: string): Promise<AuthResult> {
    return { user: await requireUser(userId), tokens: await createSession(userId) };
  }

  return {
    async requestOtp({ phone: raw }) {
      const phone = canonicalPhone(raw);
      if (!phone) throw new AuthError('invalid_phone');
      const db = await getDb();
      const at = now();
      const challengeId = newId('otp');
      const code = generateOtp(OTP_LENGTH);
      const codeHash = await hashOtp(code, challengeId);
      const expiresAt = new Date(at.getTime() + OTP_TTL_MS).toISOString();
      // Limit check, supersede and insert in ONE transaction: parallel requests can't all pass the
      // cooldown/hourly cap (found in the Phase 8 security review: SMS bombing / cost).
      await db.transaction(async tx => {
        const { rows } = await tx.execute(
          `SELECT count(*) AS n, max(created_at) AS latest FROM otp_challenges
            WHERE phone = ? AND created_at > ?`,
          [phone, new Date(at.getTime() - 60 * 60_000).toISOString()],
        );
        const recent = z
          .object({ n: z.number().int(), latest: z.string().nullable() })
          .parse(rows[0] ?? { n: 0, latest: null });
        if (
          recent.n >= MAX_CODES_PER_HOUR ||
          (recent.latest && at.getTime() - new Date(recent.latest).getTime() < RESEND_COOLDOWN_MS)
        ) {
          throw new AuthError('otp_rate_limited');
        }
        // Only the newest code works.
        await tx.execute(
          'UPDATE otp_challenges SET consumed_at = ? WHERE phone = ? AND consumed_at IS NULL',
          [at.toISOString(), phone],
        );
        await tx.execute(
          `INSERT INTO otp_challenges (id, phone, code_hash, created_at, expires_at)
           VALUES (?, ?, ?, ?, ?)`,
          [challengeId, phone, codeHash, at.toISOString(), expiresAt],
        );
      });
      // Purge old challenges (housekeeping; the backend does this server-side).
      await db.execute('DELETE FROM otp_challenges WHERE created_at < ?', [
        new Date(at.getTime() - 24 * 60 * 60_000).toISOString(),
      ]);
      return {
        challengeId,
        phone,
        codeLength: OTP_LENGTH,
        expiresAt,
        resendAvailableAt: new Date(at.getTime() + RESEND_COOLDOWN_MS).toISOString(),
        ...(exposeCode ? { devCode: code } : {}),
      };
    },

    async verifyOtp({ challengeId, code }) {
      if (!/^\d{4,8}$/.test(code)) throw new AuthError('otp_invalid');
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT id, phone, code_hash, expires_at, attempts, consumed_at, registration_expires_at
           FROM otp_challenges WHERE id = ?`,
        [challengeId],
      );
      const challenge = rows[0] ? challengeRow.parse(rows[0]) : null;
      if (!challenge) throw new AuthError('otp_invalid');
      const at = now();
      if (challenge.consumed_at || new Date(challenge.expires_at) <= at) {
        throw new AuthError('otp_expired');
      }
      // Count the attempt BEFORE checking the code, atomically: parallel guesses all count.
      const counted = await db.execute(
        `UPDATE otp_challenges SET attempts = attempts + 1
          WHERE id = ? AND consumed_at IS NULL AND attempts < ?`,
        [challengeId, MAX_VERIFY_ATTEMPTS],
      );
      if (counted.rowsAffected !== 1) throw new AuthError('otp_attempts_exceeded');

      if (!(await verifyOtp(code, challengeId, challenge.code_hash))) {
        const left = MAX_VERIFY_ATTEMPTS - (challenge.attempts + 1);
        throw new AuthError(left <= 0 ? 'otp_attempts_exceeded' : 'otp_invalid');
      }
      const consumed = await db.execute(
        'UPDATE otp_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL',
        [at.toISOString(), challengeId],
      );
      if (consumed.rowsAffected !== 1) throw new AuthError('otp_expired'); // lost a race

      const existing = await findUser('u.phone = ?', challenge.phone);
      if (existing) {
        return { status: 'signed_in', ...(await signInUser(existing.id)) };
      }
      const registrationToken = newToken();
      await db.execute(
        `UPDATE otp_challenges SET registration_token_hash = ?, registration_expires_at = ?
          WHERE id = ?`,
        [
          hashToken(registrationToken),
          new Date(at.getTime() + REGISTRATION_TTL_MS).toISOString(),
          challengeId,
        ],
      );
      return { status: 'profile_required', registrationToken };
    },

    async completeRegistration({ registrationToken, displayName }) {
      const name = displayName.trim().replace(/\s+/g, ' ');
      if (name.length < NAME_MIN || name.length > NAME_MAX) throw new AuthError('invalid_name');
      const db = await getDb();
      const tokenHash = hashToken(registrationToken);
      const { rows } = await db.execute(
        `SELECT id, phone, code_hash, expires_at, attempts, consumed_at, registration_expires_at
           FROM otp_challenges WHERE registration_token_hash = ?`,
        [tokenHash],
      );
      const challenge = rows[0] ? challengeRow.parse(rows[0]) : null;
      const at = now();
      if (
        !challenge?.registration_expires_at ||
        new Date(challenge.registration_expires_at) <= at
      ) {
        throw new AuthError('registration_expired');
      }
      // Single use: clear the ticket atomically before creating anything.
      const redeemed = await db.execute(
        `UPDATE otp_challenges SET registration_token_hash = NULL, registration_expires_at = NULL
          WHERE id = ? AND registration_token_hash = ?`,
        [challenge.id, tokenHash],
      );
      if (redeemed.rowsAffected !== 1) throw new AuthError('registration_expired');

      // The number may have been registered meanwhile (another device): use that account.
      const existing = await findUser('u.phone = ?', challenge.phone);
      if (existing) return signInUser(existing.id);

      const id = newId('usr');
      try {
        await db.execute(
          'INSERT INTO users (id, phone, display_name, created_at) VALUES (?, ?, ?, ?)',
          [id, challenge.phone, name, at.toISOString()],
        );
      } catch (error) {
        // Lost a race with another registration of the same number (UNIQUE phone): use that account.
        const winner = await findUser('u.phone = ?', challenge.phone);
        if (winner) return signInUser(winner.id);
        throw error;
      }
      return signInUser(id);
    },

    async resumeSession(refreshToken) {
      const db = await getDb();
      const { rows } = await db.execute(
        'SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ?',
        [hashToken(refreshToken)],
      );
      const session = rows[0] ? sessionRow.parse(rows[0]) : null;
      if (!session) {
        throw new AuthError('session_invalid');
      }
      if (session.revoked_at) {
        // Replay of a rotated/revoked token: assume theft and end every session of this user.
        await db.execute(
          'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
          [now().toISOString(), session.user_id],
        );
        throw new AuthError('session_invalid');
      }
      if (new Date(session.expires_at) <= now()) {
        throw new AuthError('session_invalid');
      }
      // Conditional revoke: of two concurrent resumes with the same token, exactly one wins.
      const revoked = await db.execute(
        'UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL',
        [now().toISOString(), session.id],
      );
      if (revoked.rowsAffected !== 1) {
        throw new AuthError('session_invalid');
      }
      return signInUser(session.user_id);
    },

    /** Housekeeping (the backend does this on a schedule): drop long-dead session rows. */
    async purgeSessions() {
      const db = await getDb();
      const cutoff = new Date(now().getTime() - 30 * 24 * 60 * 60_000).toISOString();
      const result = await db.execute(
        'DELETE FROM sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)',
        [now().toISOString(), cutoff],
      );
      return result.rowsAffected;
    },

    async signOut(refreshToken) {
      const db = await getDb();
      await db.execute(
        'UPDATE sessions SET revoked_at = ? WHERE refresh_token_hash = ? AND revoked_at IS NULL',
        [now().toISOString(), hashToken(refreshToken)],
      );
    },

    async getUser(userId) {
      const row = await findUser('u.id = ?', userId);
      return row ? toUser(row) : null;
    },

    async applyForSeller(userId, rawStoreName) {
      const storeName = rawStoreName.trim().replace(/\s+/g, ' ');
      // Server-side: 2–60 visible characters, no control or bidirectional-override characters
      // (those can disguise a name as another store's).
      if (
        storeName.length < 2 ||
        storeName.length > 60 ||
        // eslint-disable-next-line no-control-regex -- deliberately rejecting control characters
        /[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(storeName)
      ) {
        throw new AuthError('invalid_name');
      }
      const user = await requireUser(userId);
      if (user.seller && user.seller.status !== 'rejected') {
        throw new AuthError('not_allowed');
      }
      const db = await getDb();
      if (user.seller) {
        await db.execute("UPDATE sellers SET display_name = ?, status = 'pending' WHERE id = ?", [
          storeName,
          user.seller.id,
        ]);
      } else {
        await db.execute(
          "INSERT INTO sellers (id, display_name, status, created_at, user_id) VALUES (?, ?, 'pending', ?, ?)",
          [newId('sel'), storeName, now().toISOString(), userId],
        );
      }
      return requireUser(userId);
    },

    async decideSellerApplication(
      userId,
      decision: Extract<SellerStatus, 'approved' | 'rejected'>,
    ) {
      const user = await requireUser(userId);
      if (!user.seller || user.seller.status !== 'pending') {
        throw new AuthError('not_allowed');
      }
      const db = await getDb();
      await db.execute('UPDATE sellers SET status = ? WHERE id = ?', [decision, user.seller.id]);
      return requireUser(userId);
    },
  };
}
