import { env } from '@/core/config/env';
import { getDatabase } from '@/core/database/database';
import { apiClient } from '@/core/network/clients';
import { getSessionUser } from '@/features/auth';

import type { AddressRepository, CartRepository, OrderRepository } from '../model/repositories';
import { createAddressRepository } from './addressRepository';
import { createCartRepository } from './cartRepository';
import {
  createHttpAddressRepository,
  createHttpCartRepository,
  createHttpOrderRepository,
} from './httpOrdersRepositories';
import { createOrderRepository } from './orderRepository';

/**
 * The CLIENT contracts, implemented locally: the local "server" (encrypted SQLite) gets the signed-in
 * user here, the way the backend reads it from the access token. Swapping to the NestJS API = replacing
 * these three objects with HTTP clients; hooks and screens don't change.
 */
const cart = createCartRepository(getDatabase);
const addresses = createAddressRepository(getDatabase);
const orders = createOrderRepository(getDatabase);

const localCartRepository: CartRepository = {
  getCart: () => cart.getCart(getSessionUser()),
  addItem: (variantId, quantity) => cart.addItem(getSessionUser(), variantId, quantity),
  setQuantity: (variantId, quantity) => cart.setQuantity(getSessionUser(), variantId, quantity),
};

const localAddressRepository: AddressRepository = {
  list: () => addresses.list(getSessionUser()),
  save: (input, id) => addresses.save(getSessionUser(), input, id),
  setDefault: id => addresses.setDefault(getSessionUser(), id),
  remove: id => addresses.remove(getSessionUser(), id),
};

const localOrderRepository: OrderRepository = {
  placeOrder: input => orders.placeOrder(getSessionUser(), input),
  listOrders: () => orders.listOrders(getSessionUser()),
  getOrder: id => orders.getOrder(getSessionUser(), id),
};

/** `DATA_SOURCE=api` → the NestJS API (identity from the token); `local` → SQLite for the session user. */
const useApi = env.DATA_SOURCE === 'api';
export const cartRepository: CartRepository = useApi
  ? createHttpCartRepository(apiClient)
  : localCartRepository;
export const addressRepository: AddressRepository = useApi
  ? createHttpAddressRepository(apiClient)
  : localAddressRepository;
export const orderRepository: OrderRepository = useApi
  ? createHttpOrderRepository(apiClient)
  : localOrderRepository;
