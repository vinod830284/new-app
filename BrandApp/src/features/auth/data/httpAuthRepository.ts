import { z } from 'zod';

import { isAppError } from '@/core/errors/AppError';
import type { HttpClient } from '@/core/network/httpClient';

import type { AuthRepository } from '../model/authRepository';
import { AuthError, type AuthErrorCode } from '../model/errors';
import type { AuthResult, OtpChallenge, User, VerifyOtpResult } from '../model/types';

/**
 * The NestJS API behind the same contract as the local repository (docs/api/openapi.yaml → auth).
 * Identity comes from the access token: `getUser` / `applyForSeller` ignore the user id argument
 * the local repository needs. Server error codes become the same AuthErrors the screens already show.
 */
const AUTH_CODES: readonly AuthErrorCode[] = [
  'invalid_phone',
  'invalid_name',
  'otp_invalid',
  'otp_expired',
  'otp_attempts_exceeded',
  'otp_rate_limited',
  'registration_expired',
  'session_invalid',
  'not_allowed',
  'provider_unavailable',
];

const userSchema: z.ZodType<User> = z.object({
  id: z.string(),
  phone: z.string(),
  displayName: z.string(),
  permissions: z.array(z.string()),
  seller: z
    .object({
      id: z.string(),
      storeName: z.string(),
      status: z.enum(['pending', 'approved', 'rejected', 'suspended']),
    })
    .nullable(),
});
const authResultSchema: z.ZodType<AuthResult> = z.object({
  user: userSchema,
  tokens: z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(1) }),
});
const challengeSchema: z.ZodType<OtpChallenge> = z.object({
  challengeId: z.string(),
  phone: z.string(),
  codeLength: z.number().int().min(4).max(8),
  expiresAt: z.string(),
  resendAvailableAt: z.string(),
  devCode: z.string().optional(),
});
const verifySchema: z.ZodType<VerifyOtpResult> = z.union([
  z.object({
    status: z.literal('signed_in'),
    user: userSchema,
    tokens: z.object({ accessToken: z.string(), refreshToken: z.string() }),
  }),
  z.object({ status: z.literal('profile_required'), registrationToken: z.string() }),
]);
const empty = z.unknown();

/** Server `{ code }` → AuthError; network/timeouts stay AppErrors (restore keeps the session). */
async function call<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (
      isAppError(error) &&
      error.serverCode &&
      (AUTH_CODES as readonly string[]).includes(error.serverCode)
    ) {
      throw new AuthError(error.serverCode as AuthErrorCode);
    }
    if (isAppError(error) && error.status === 401) throw new AuthError('session_invalid');
    throw error;
  }
}

export function createHttpAuthRepository(api: HttpClient): AuthRepository {
  return {
    requestOtp: ({ phone }) =>
      call(
        api.request('/v1/auth/otp', {
          method: 'POST',
          body: { phone },
          schema: challengeSchema,
          authenticated: false,
        }),
      ),
    verifyOtp: input =>
      call(
        api.request('/v1/auth/otp/verify', {
          method: 'POST',
          body: input,
          schema: verifySchema,
          authenticated: false,
        }),
      ),
    completeRegistration: input =>
      call(
        api.request('/v1/auth/register', {
          method: 'POST',
          body: input,
          schema: authResultSchema,
          authenticated: false,
        }),
      ),
    // Public: must never go through the 401 → refresh path itself.
    resumeSession: refreshToken =>
      call(
        api.request('/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
          schema: authResultSchema,
          authenticated: false,
        }),
      ),
    // Server-internal (x-server-internal in the contract): nothing to do on the device.
    purgeSessions: async () => 0,
    signOut: async refreshToken => {
      await call(
        api.request('/v1/auth/logout', {
          method: 'POST',
          body: { refreshToken },
          schema: empty,
          authenticated: false,
        }),
      );
    },
    getUser: async () => call(api.request('/v1/me', { schema: userSchema })),
    applyForSeller: (_userId, storeName) =>
      call(
        api.request('/v1/seller/application', {
          method: 'POST',
          body: { storeName },
          schema: userSchema,
        }),
      ),
  };
}
