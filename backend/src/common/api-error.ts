import { HttpException, HttpStatus } from '@nestjs/common';

/** Error codes the app understands (docs/api/openapi.yaml → ErrorCode). */
export type ErrorCode =
  | 'invalid_phone'
  | 'invalid_name'
  | 'otp_invalid'
  | 'otp_expired'
  | 'otp_attempts_exceeded'
  | 'otp_rate_limited'
  | 'registration_expired'
  | 'session_invalid'
  | 'not_allowed'
  | 'provider_unavailable'
  | 'cart_empty'
  | 'cart_full'
  | 'out_of_stock'
  | 'quantity_invalid'
  | 'product_unavailable'
  | 'address_required'
  | 'address_invalid'
  | 'address_limit'
  | 'checkout_unavailable'
  | 'price_changed'
  | 'not_found'
  | 'invalid'
  | 'not_shippable'
  | 'stock_changed'
  | 'forbidden'
  | 'rate_limited'
  | 'server_error';

const STATUS: Partial<Record<ErrorCode, HttpStatus>> = {
  otp_rate_limited: HttpStatus.TOO_MANY_REQUESTS,
  otp_attempts_exceeded: HttpStatus.TOO_MANY_REQUESTS,
  rate_limited: HttpStatus.TOO_MANY_REQUESTS,
  session_invalid: HttpStatus.UNAUTHORIZED,
  not_allowed: HttpStatus.FORBIDDEN,
  forbidden: HttpStatus.FORBIDDEN,
  checkout_unavailable: HttpStatus.FORBIDDEN,
  not_found: HttpStatus.NOT_FOUND,
  product_unavailable: HttpStatus.NOT_FOUND,
  price_changed: HttpStatus.CONFLICT,
  stock_changed: HttpStatus.CONFLICT,
  not_shippable: HttpStatus.CONFLICT,
  out_of_stock: HttpStatus.CONFLICT,
  server_error: HttpStatus.INTERNAL_SERVER_ERROR,
};

export interface ApiErrorBody {
  code: ErrorCode;
  message?: string;
  variantIds?: string[];
  retryAfterSeconds?: number;
}

/** Throw this from services: `{ code }` body with the right HTTP status. */
export class ApiError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    extra: Omit<ApiErrorBody, 'code'> = {},
  ) {
    super({ code, ...extra } satisfies ApiErrorBody, STATUS[code] ?? HttpStatus.BAD_REQUEST);
  }
}
