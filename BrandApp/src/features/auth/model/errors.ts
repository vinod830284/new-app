import { AppError, type AppErrorKind } from '@/core/errors/AppError';

/**
 * Auth failures as stable codes (the backend returns the same codes); screens map them to
 * translations. No code reveals whether a phone number has an account.
 *
 * AuthError IS an AppError, so app-wide policies apply: no retries, and expected failures (wrong
 * code, rate limits) are breadcrumbs, never crash reports.
 */
export type AuthErrorCode =
  | 'invalid_phone'
  | 'invalid_name'
  | 'otp_invalid'
  | 'otp_expired'
  | 'otp_attempts_exceeded'
  | 'otp_rate_limited'
  | 'registration_expired'
  | 'session_invalid'
  | 'not_allowed'
  | 'provider_unavailable';

const KIND: Record<AuthErrorCode, AppErrorKind> = {
  invalid_phone: 'validation',
  invalid_name: 'validation',
  otp_invalid: 'validation',
  otp_expired: 'validation',
  otp_attempts_exceeded: 'validation',
  otp_rate_limited: 'validation',
  registration_expired: 'validation',
  session_invalid: 'unauthorized',
  not_allowed: 'forbidden',
  provider_unavailable: 'validation',
};

export class AuthError extends AppError {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string = code) {
    super(KIND[code], message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}
