import type { ProductErrors } from './productForm';

/** Seller tool failures: `invalid` carries per-field translation keys for the form. */
export class SellerError extends Error {
  constructor(
    readonly code: 'not_found' | 'invalid' | 'not_shippable' | 'stock_changed',
    readonly errors: ProductErrors = {},
  ) {
    super(code);
    this.name = 'SellerError';
  }
}
