import { AppError, type AppErrorKind } from '@/core/errors/AppError';

/** Order/cart failures as stable codes (the backend returns the same); screens translate them. */
export type OrderErrorCode =
  | 'cart_empty'
  | 'cart_full'
  | 'out_of_stock'
  | 'quantity_invalid'
  | 'product_unavailable'
  | 'address_required'
  | 'address_invalid'
  | 'address_limit'
  | 'checkout_unavailable'
  | 'price_changed';

const KIND: Record<OrderErrorCode, AppErrorKind> = {
  cart_empty: 'validation',
  cart_full: 'validation',
  out_of_stock: 'validation',
  quantity_invalid: 'validation',
  product_unavailable: 'not_found',
  address_required: 'validation',
  address_invalid: 'validation',
  address_limit: 'validation',
  checkout_unavailable: 'forbidden',
  price_changed: 'validation',
};

export class OrderError extends AppError {
  readonly code: OrderErrorCode;
  /** For `out_of_stock`: the variants that can't be fulfilled. */
  override readonly variantIds: readonly string[];

  constructor(code: OrderErrorCode, variantIds: readonly string[] = []) {
    super(KIND[code], code);
    this.name = 'OrderError';
    this.code = code;
    this.variantIds = variantIds;
  }
}

export function isOrderError(error: unknown): error is OrderError {
  return error instanceof OrderError;
}
