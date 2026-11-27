import type { AppErrorKind } from '@/core/errors/AppError';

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
  login_succeeded: { method: 'password' };
  login_failed: { reason: AppErrorKind };
  logout_completed: { reason: 'user' | 'session_expired' };
  product_opened: { product_id: number; position: number };
  product_list_paginated: { page: number };
  force_update_shown: { minimum_version: string };
  update_store_opened: { type: 'force' | 'soft' };
  notification_opened: { route: string };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;
