import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import { ApiError } from '../common/api-error';
import { newId, randomToken, sha256 } from '../common/ids';
import { env } from '../config/env';
import { Prisma } from '../generated/prisma/client';
import { PrismaService, type Tx } from '../prisma.service';
import { permissionsFor } from './permissions';
import { ACCESS_TTL_SECONDS, TokensService } from './tokens.service';

// Same limits as the app's local server (src/features/auth/data/localAuthRepository.ts).
export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 5 * 60_000;
/** Production default 30 s (env OTP_RESEND_COOLDOWN_SECONDS; may only be relaxed in development). */
export const RESEND_COOLDOWN_MS = 30_000;
export const MAX_VERIFY_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;
export const REGISTRATION_TTL_MS = 10 * 60_000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60_000;
/** A refresh token rotated less than this long ago may be replayed once (two app requests racing). */
export const ROTATION_GRACE_MS = 30_000;

// eslint-disable-next-line no-control-regex -- deliberately rejecting control and bidi characters
const NAME_FORBIDDEN = /[\u0000-\u001F\u007F‎‏‪-‮⁦-⁩]/;

export function canonicalPhone(phone: unknown): string | null {
  if (typeof phone !== 'string' || !/^\+[1-9]\d{7,14}$/.test(phone)) return null;
  if (phone.startsWith('+91')) return /^\+91[6-9]\d{9}$/.test(phone) ? phone : null;
  return phone;
}

export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 60 || NAME_FORBIDDEN.test(name)) return null;
  return name;
}

const hmac = (code: string) => createHmac('sha256', env().OTP_PEPPER).update(code).digest('hex');

function sameHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

export interface UserDto {
  id: string;
  phone: string;
  displayName: string;
  permissions: string[];
  seller: { id: string; storeName: string; status: string } | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
  ) {}

  async getUser(userId: string, db: Tx | PrismaService = this.prisma): Promise<UserDto> {
    const user = await db.user.findUnique({ where: { id: userId }, include: { seller: true } });
    if (!user) throw new ApiError('session_invalid');
    return {
      id: user.id,
      phone: user.phone,
      displayName: user.displayName,
      permissions: permissionsFor(user.seller?.status ?? null),
      seller: user.seller
        ? { id: user.seller.id, storeName: user.seller.displayName, status: user.seller.status }
        : null,
    };
  }

  /** Limit check + supersede + insert under a per-phone lock: concurrent requests can't exceed the limit. */
  async requestOtp(rawPhone: unknown) {
    const phone = canonicalPhone(rawPhone);
    if (!phone) throw new ApiError('invalid_phone');
    const code = String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
    const now = new Date();

    const challenge = await this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'otp:' + phone}))`;
      const recent = await tx.otpChallenge.findMany({
        where: { phone, createdAt: { gt: new Date(now.getTime() - 60 * 60_000) } },
        orderBy: { createdAt: 'desc' },
      });
      const last = recent[0];
      if (last && last.resendAvailableAt > now) {
        throw new ApiError('otp_rate_limited', {
          retryAfterSeconds: Math.ceil((last.resendAvailableAt.getTime() - now.getTime()) / 1000),
        });
      }
      if (recent.length >= env().OTP_MAX_PER_HOUR) throw new ApiError('otp_rate_limited');
      // Supersede open challenges: only the newest code works.
      await tx.otpChallenge.updateMany({
        where: { phone, consumedAt: null },
        data: { consumedAt: now },
      });
      return tx.otpChallenge.create({
        data: {
          id: newId('otp'),
          phone,
          codeHmac: hmac(code),
          expiresAt: new Date(now.getTime() + OTP_TTL_MS),
          resendAvailableAt: new Date(now.getTime() + env().OTP_RESEND_COOLDOWN_SECONDS * 1000),
          createdAt: now,
        },
      });
    });

    // Production sends the SMS here (provider adapter). Never log the code.
    return {
      challengeId: challenge.id,
      phone,
      codeLength: OTP_LENGTH,
      expiresAt: challenge.expiresAt.toISOString(),
      resendAvailableAt: challenge.resendAvailableAt.toISOString(),
      ...(env().OTP_DEV_ECHO ? { devCode: code } : {}),
    };
  }

  async verifyOtp(challengeId: string, code: string) {
    const now = new Date();
    const outcome = await this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM otp_challenges WHERE id = ${challengeId} FOR UPDATE`;
      if (!rows[0]) return { error: 'otp_invalid' as const };
      const challenge = await tx.otpChallenge.findUniqueOrThrow({ where: { id: challengeId } });
      if (challenge.consumedAt) return { error: 'otp_invalid' as const };
      if (challenge.expiresAt <= now) return { error: 'otp_expired' as const };
      if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) return { error: 'otp_attempts_exceeded' as const };
      if (!sameHex(challenge.codeHmac, hmac(code))) {
        // Count the failed attempt even though we report an error (committed, not rolled back).
        await tx.otpChallenge.update({ where: { id: challengeId }, data: { attempts: { increment: 1 } } });
        return {
          error:
            challenge.attempts + 1 >= MAX_VERIFY_ATTEMPTS
              ? ('otp_attempts_exceeded' as const)
              : ('otp_invalid' as const),
        };
      }
      await tx.otpChallenge.update({ where: { id: challengeId }, data: { consumedAt: now } });
      const user = await tx.user.findUnique({ where: { phone: challenge.phone } });
      if (user) return { userId: user.id };
      const registrationToken = randomToken();
      await tx.registrationToken.create({
        data: {
          tokenHash: sha256(registrationToken),
          phone: challenge.phone,
          expiresAt: new Date(now.getTime() + REGISTRATION_TTL_MS),
        },
      });
      return { registrationToken };
    });

    if ('error' in outcome && outcome.error) throw new ApiError(outcome.error);
    if ('registrationToken' in outcome) {
      return { status: 'profile_required' as const, registrationToken: outcome.registrationToken };
    }
    return { status: 'signed_in' as const, ...(await this.startSession(outcome.userId as string)) };
  }

  async completeRegistration(registrationToken: string, rawName: unknown) {
    const displayName = cleanName(rawName);
    if (!displayName) throw new ApiError('invalid_name');
    const now = new Date();
    const userId = await this.prisma.$transaction(async tx => {
      const token = await tx.registrationToken.findUnique({ where: { tokenHash: sha256(registrationToken) } });
      if (!token || token.usedAt || token.expiresAt <= now) throw new ApiError('registration_expired');
      await tx.registrationToken.update({ where: { tokenHash: token.tokenHash }, data: { usedAt: now } });
      const existing = await tx.user.findUnique({ where: { phone: token.phone } });
      if (existing) return existing.id; // another device registered the number first: sign in to it
      try {
        const created = await tx.user.create({
          data: { id: newId('usr'), phone: token.phone, displayName, createdAt: now },
        });
        return created.id;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const winner = await tx.user.findUniqueOrThrow({ where: { phone: token.phone } });
          return winner.id;
        }
        throw error;
      }
    });
    return this.startSession(userId);
  }

  private async startSession(userId: string) {
    const refreshToken = randomToken();
    const now = Date.now();
    const session = await this.prisma.session.create({
      data: {
        id: newId('ses'),
        userId,
        familyId: newId('fam'),
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(now + SESSION_TTL_MS),
      },
    });
    return {
      user: await this.getUser(userId),
      tokens: { accessToken: this.tokens.signAccess(userId, session.id), refreshToken },
    };
  }

  /**
   * Rotation: the presented token is retired and a new one issued in the same family, with the
   * family's absolute expiry. Presenting a retired token again (outside a short grace window for
   * racing requests) is treated as theft: the whole family is revoked.
   */
  async refresh(refreshToken: string) {
    const now = new Date();
    const result = await this.prisma.$transaction(async tx => {
      const current = await tx.session.findUnique({ where: { tokenHash: sha256(refreshToken) } });
      if (!current || current.revokedAt || current.expiresAt <= now) return null;
      if (current.rotatedAt) {
        if (now.getTime() - current.rotatedAt.getTime() > ROTATION_GRACE_MS) {
          await tx.session.updateMany({ where: { familyId: current.familyId }, data: { revokedAt: now } });
          return 'reused' as const;
        }
      } else {
        await tx.session.update({ where: { id: current.id }, data: { rotatedAt: now } });
      }
      const next = randomToken();
      const session = await tx.session.create({
        data: {
          id: newId('ses'),
          userId: current.userId,
          familyId: current.familyId,
          tokenHash: sha256(next),
          expiresAt: current.expiresAt,
        },
      });
      return { userId: current.userId, sessionId: session.id, refreshToken: next };
    });
    if (result === null || result === 'reused') throw new ApiError('session_invalid');
    return {
      user: await this.getUser(result.userId),
      tokens: {
        accessToken: this.tokens.signAccess(result.userId, result.sessionId),
        refreshToken: result.refreshToken,
      },
    };
  }

  /** Revokes the whole sign-in (family). Idempotent; unknown tokens are ignored. */
  async signOut(refreshToken: string): Promise<void> {
    const session = await this.prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) } });
    if (!session) return;
    await this.prisma.session.updateMany({
      where: { familyId: session.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Server-internal (AuthRepository.purgeSessions): delete dead sessions and challenges. */
  async purgeExpired(): Promise<number> {
    const now = new Date();
    const sessions = await this.prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.prisma.otpChallenge.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 86_400_000) } } });
    await this.prisma.registrationToken.deleteMany({ where: { expiresAt: { lt: now } } });
    return sessions.count;
  }

  async applyForSeller(userId: string, rawStoreName: unknown) {
    const storeName = cleanName(rawStoreName);
    if (!storeName) throw new ApiError('invalid_name');
    await this.prisma.$transaction(async tx => {
      const seller = await tx.seller.findUnique({ where: { userId } });
      if (seller && seller.status !== 'rejected') throw new ApiError('not_allowed');
      if (seller) {
        await tx.seller.update({
          where: { id: seller.id },
          data: { displayName: storeName, status: 'pending', appliedAt: new Date(), decidedAt: null },
        });
      } else {
        await tx.seller.create({ data: { id: newId('sel'), userId, displayName: storeName, status: 'pending' } });
      }
    });
    return this.getUser(userId);
  }
}

export { ACCESS_TTL_SECONDS };
