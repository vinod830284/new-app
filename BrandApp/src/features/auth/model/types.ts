/**
 * Domain model, the same shape as the backend's user/auth responses (see docs/api/auth.md).
 * Independent of storage (local SQLite now, NestJS later).
 */
export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface SellerProfile {
  id: string;
  storeName: string;
  status: SellerStatus;
}

export interface User {
  id: string;
  /** E.164, e.g. +919000000001. */
  phone: string;
  displayName: string;
  /**
   * What this user may do, decided by the SERVER and sent with the user. The app only reads it
   * (tabs, buttons); repositories re-check it on every call.
   */
  permissions: string[];
  /** Present once the user has applied to sell. Selling requires status 'approved'. */
  seller: SellerProfile | null;
}

/** Which side of the app is shown. Only users with `seller:dashboard` can switch to 'seller'. */
export type Role = 'buyer' | 'seller';

/** 'locked': a session exists but is sealed behind app lock (cold start) until the user unlocks. */
/** 'restore_failed': the session couldn't be checked for a non-auth reason; credentials are kept. */
export type SessionStatus =
  | 'restoring'
  | 'locked'
  | 'authenticated'
  | 'unauthenticated'
  | 'restore_failed';

export type SignOutReason = 'user' | 'session_expired';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult {
  user: User;
  tokens: SessionTokens;
}

/** A code was sent. The same response whether or not the number has an account (no enumeration). */
export interface OtpChallenge {
  challengeId: string;
  /** E.164 the code was sent to. */
  phone: string;
  codeLength: number;
  /** ISO-8601 UTC. */
  expiresAt: string;
  /** ISO-8601 UTC: when "Resend" becomes available. */
  resendAvailableAt: string;
  /** DEVELOPMENT ONLY: the code, because there is no SMS without the backend. Never in release. */
  devCode?: string;
}

/** Existing number → signed in. New number → the profile step must follow (no account yet). */
export type VerifyOtpResult =
  | ({ status: 'signed_in' } & AuthResult)
  | { status: 'profile_required'; registrationToken: string };
