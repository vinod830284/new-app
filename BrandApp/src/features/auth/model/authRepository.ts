import type { AuthResult, OtpChallenge, User, VerifyOtpResult } from './types';

/**
 * Account/session contract: exactly the backend's auth API (docs/api/auth.md). Local SQLite
 * implementation today; the NestJS client implements the same interface later, so screens and
 * authService do not change.
 *
 * Phone sign-in, one flow for everyone:
 *   requestOtp(phone) → verifyOtp(challenge, code)
 *     → existing number: signed in to THAT account (never a second account)
 *     → new number: completeRegistration(ticket, name) creates the account
 */
export interface AuthRepository {
  /** Sends a code. Same response for known and unknown numbers. */
  requestOtp(input: { phone: string }): Promise<OtpChallenge>;
  verifyOtp(input: { challengeId: string; code: string }): Promise<VerifyOtpResult>;
  /** Redeems the ticket from `profile_required` (single use, short-lived). */
  completeRegistration(input: {
    registrationToken: string;
    displayName: string;
  }): Promise<AuthResult>;
  /** Validates the refresh token, ROTATES it (old one revoked) and returns the user. */
  resumeSession(refreshToken: string): Promise<AuthResult>;
  /** Deletes expired sessions and ones revoked more than 30 days ago; returns how many. */
  purgeSessions(): Promise<number>;
  /** Revokes the session. Idempotent. */
  signOut(refreshToken: string): Promise<void>;
  getUser(userId: string): Promise<User | null>;
  /** Store name: 2–60 visible characters (validated by the server). */
  applyForSeller(userId: string, storeName: string): Promise<User>;
  // Approving/rejecting applications is an ADMIN endpoint (web admin), deliberately not here.
}
