import { env } from '@/core/config/env';
import { getDatabase } from '@/core/database/database';
import { apiClient } from '@/core/network/clients';
import { getSessionUser } from '@/features/auth';

import type { SellerRepository } from '../model/sellerRepository';
import { createHttpSellerRepository } from './httpSellerRepository';
import { createSellerRepository } from './sellerRepository';

/** Client contract, implemented locally (signed-in seller bound here, like the token on the server). */
const local = createSellerRepository(getDatabase);

const localAdapter: SellerRepository = {
  getDashboard: () => local.getDashboard(getSessionUser()),
  listProducts: status => local.listProducts(getSessionUser(), status),
  getProduct: id => local.getProduct(getSessionUser(), id),
  saveProduct: (draft, status, id, loadedStock) =>
    local.saveProduct(getSessionUser(), draft, status, id, loadedStock),
  setStatus: (id, status) => local.setStatus(getSessionUser(), id, status),
  setStock: (variantId, stock) => local.setStock(getSessionUser(), variantId, stock),
  listReceivedOrders: () => local.listReceivedOrders(getSessionUser()),
  getReceivedOrder: orderId => local.getReceivedOrder(getSessionUser(), orderId),
  markShipped: orderId => local.markShipped(getSessionUser(), orderId),
};

/** `DATA_SOURCE=api` → the NestJS API (seller from the token); `local` → SQLite for the session user. */
export const sellerRepository: SellerRepository =
  env.DATA_SOURCE === 'api' ? createHttpSellerRepository(apiClient) : localAdapter;
