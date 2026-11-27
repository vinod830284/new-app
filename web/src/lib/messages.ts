import { ApiError } from './api';

/** Same messages as the app (BrandApp/src/locales/en.json errors). */
const MESSAGES: Record<string, string> = {
  invalid_phone: 'Enter a valid 10-digit mobile number.',
  invalid_name: 'Use 2–60 letters.',
  otp_invalid: "That code isn't right. Check it and try again.",
  otp_expired: 'That code has expired. Request a new one.',
  otp_attempts_exceeded: 'Too many wrong codes. Request a new one.',
  otp_rate_limited: 'Too many codes requested. Wait a moment and try again.',
  registration_expired: 'This step expired. Start again with your number.',
  session_invalid: 'Your session ended. Sign in again.',
  not_allowed: "You can't do that with this account.",
  cart_empty: 'Your bag is empty.',
  cart_full: 'Your bag is full. Remove something first.',
  out_of_stock: 'Some items are no longer available in that quantity.',
  quantity_invalid: 'You can add up to 10 of an item (within stock).',
  product_unavailable: 'This item is no longer available.',
  address_required: 'Choose a delivery address.',
  address_invalid: 'Check the highlighted address details.',
  address_limit: 'You can save up to 10 addresses.',
  checkout_unavailable: "Checkout isn't available right now. Try again.",
  price_changed: 'Prices changed since you opened your bag. Check the new total.',
  stock_changed: 'Stock changed since you opened this product (an order came in). Reload and try again.',
  not_shippable: 'This order has nothing left to ship.',
  not_found: "We couldn't find that.",
  invalid: 'Check the details and try again.',
  rate_limited: 'Too many requests. Wait a moment and try again.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return MESSAGES[error.code] ?? 'Something went wrong. Try again.';
  if (error instanceof TypeError) return "Can't reach the server. Check your connection.";
  return 'Something went wrong. Try again.';
}
