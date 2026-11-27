/** Domain model — independent of the backend DTO shape. */
export interface User {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
}

export type SessionStatus = 'restoring' | 'authenticated' | 'unauthenticated';

export type SignOutReason = 'user' | 'session_expired';
