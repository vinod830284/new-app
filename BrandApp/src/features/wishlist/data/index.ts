import { env } from '@/core/config/env';
import { getDatabase } from '@/core/database/database';
import { apiClient } from '@/core/network/clients';
import { getSessionUser } from '@/features/auth';

import type { WishlistRepository } from '../model/wishlistRepository';
import { createHttpWishlistRepository } from './httpWishlistRepository';
import { createWishlistRepository } from './wishlistRepository';

/** Client contract, implemented locally (signed-in user bound here, like the token on the server). */
const local = createWishlistRepository(getDatabase);

const localAdapter: WishlistRepository = {
  listProductIds: () => local.listProductIds(getSessionUser()),
  add: productId => local.add(getSessionUser(), productId),
  remove: productId => local.remove(getSessionUser(), productId),
};

/** `DATA_SOURCE=api` → the NestJS API (identity from the token); `local` → SQLite for the session user. */
export const wishlistRepository: WishlistRepository =
  env.DATA_SOURCE === 'api' ? createHttpWishlistRepository(apiClient) : localAdapter;
