import type { Address, AddressInput, Cart, Order, OrderSummary } from './types';

/**
 * CLIENT contracts of the bag, address and order APIs (docs/api/orders.md). There is no user
 * parameter: the server derives the user from the access token. Local implementations live in
 * `data/` (encrypted SQLite) and bind the signed-in user; the NestJS client will implement the same
 * interfaces with HTTP calls.
 */
export interface CartRepository {
  getCart(): Promise<Cart>;
  /** Adds to the existing line; the line may not exceed stock or 10. */
  addItem(variantId: string, quantity?: number): Promise<Cart>;
  /** 0 removes the line. */
  setQuantity(variantId: string, quantity: number): Promise<Cart>;
}

export interface AddressRepository {
  /** Default first. */
  list(): Promise<Address[]>;
  save(input: AddressInput, id?: string): Promise<Address>;
  setDefault(id: string): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface PlaceOrderInput {
  addressId: string;
  /** One per checkout attempt: retries return the same order. */
  idempotencyKey: string;
  /** The total the buyer saw; a different server total fails with `price_changed`. */
  expectedTotalMinor: number;
}

export interface OrderRepository {
  placeOrder(input: PlaceOrderInput): Promise<Order>;
  listOrders(): Promise<OrderSummary[]>;
  /** null for unknown ids and other users' orders. */
  getOrder(id: string): Promise<Order | null>;
}
