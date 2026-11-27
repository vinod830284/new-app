import type { AppErrorKind } from '@/core/errors/AppError';

/** Mirrors the auth feature's error codes (core must not import features). */
type AuthFailureCode =
  | 'invalid_phone'
  | 'invalid_name'
  | 'otp_invalid'
  | 'otp_expired'
  | 'otp_attempts_exceeded'
  | 'otp_rate_limited'
  | 'registration_expired'
  | 'session_invalid'
  | 'not_allowed'
  | 'provider_unavailable';

/**
 * The analytics tracking plan, as code. Every event the app may send is declared
 * here with its exact properties, so:
 *  - event names and property names cannot drift or be misspelled
 *  - product/analytics can review the plan in one file
 *  - no PII can be added without it being visible in review
 *
 * Conventions: `object_action` in snake_case, past tense; snake_case properties;
 * never send names, emails, phone numbers, free text or tokens.
 */
export interface AnalyticsEventMap {
  otp_requested: Record<string, never>;
  login_succeeded: { method: 'phone_otp' };
  login_failed: { reason: AppErrorKind | AuthFailureCode };
  sign_up_completed: { method: 'phone_otp' };
  seller_application_submitted: Record<string, never>;
  role_switched: { role: 'buyer' | 'seller' };
  filters_drawer_opened: Record<string, never>;
  product_list_filtered: {
    filters: number;
    sort: 'relevance' | 'popular' | 'newest' | 'price_asc' | 'price_desc' | 'discount';
  };
  search_submitted: Record<string, never>;
  search_suggestion_opened: { kind: 'product' | 'category' | 'brand' | 'did_you_mean' };
  product_viewed: { category_id: string };
  wishlist_item_added: Record<string, never>;
  cart_item_added: Record<string, never>;
  seller_product_saved: { status: 'draft' | 'active' | 'archived'; is_new: boolean };
  seller_order_shipped: Record<string, never>;
  checkout_started: { item_count: number };
  order_placed: { item_count: number };
  order_failed: { reason: string };
  wishlist_item_removed: Record<string, never>;
  logout_completed: { reason: 'user' | 'session_expired' };
  force_update_shown: { minimum_version: string };
  update_store_opened: { type: 'force' | 'soft' };
  notification_opened: { route: string };
  security_threat_detected: { threat: string; response: 'block' | 'report' };
  app_lock_changed: { enabled: boolean };
  app_unlock_failed: { reason: 'cancelled' | 'failed' | 'invalidated' };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;
