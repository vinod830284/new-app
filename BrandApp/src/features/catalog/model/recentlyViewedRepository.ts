/**
 * CLIENT contract of the recently-viewed API (docs/api/openapi.yaml → /v1/me/recently-viewed). The
 * server derives the user from the access token. The device keeps its own list too (works signed out).
 */
export interface RecentlyViewedRepository {
  /** Product ids the signed-in user opened, newest first (max 20; unavailable products left out). */
  list(): Promise<string[]>;
  /** Idempotent; newest first. Also uploads views made while signed out. The server keeps the newest 20. */
  record(productIds: readonly string[]): Promise<void>;
}
