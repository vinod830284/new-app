import { toUserMessage } from '@/core/errors/userMessage';
import { t } from '@/core/i18n/i18n';

import { isOrderError } from './errors';

/** User-facing text for a cart/checkout failure (translated). */
export function orderErrorMessage(error: unknown): string {
  return isOrderError(error) ? t(`orderErrors.${error.code}`) : toUserMessage(error);
}

/** Short, readable order number for people ("#B07F1AB6"); the full id stays in data and links. */
export function displayOrderNumber(id: string): string {
  return `#${id.replace(/^ord_/, '').slice(-8).toUpperCase()}`;
}

/** Translation key per order status (typed, so a new status can't ship without copy). */
export const ORDER_STATUS_KEY = {
  placed: 'orders.status.placed',
  shipped: 'orders.status.shipped',
  delivered: 'orders.status.delivered',
  cancelled: 'orders.status.cancelled',
} as const satisfies Record<import('./types').OrderStatus, string>;
