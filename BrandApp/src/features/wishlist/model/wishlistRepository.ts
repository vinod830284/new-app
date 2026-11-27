/**
 * CLIENT contract of the wishlist API: the server derives the user from the access token.
 * Only ids are stored; product data comes from the catalog.
 */
export interface WishlistRepository {
  /** Newest first. */
  listProductIds(): Promise<string[]>;
  /** Idempotent; only products a buyer can see. */
  add(productId: string): Promise<void>;
  /** Idempotent. */
  remove(productId: string): Promise<void>;
}
