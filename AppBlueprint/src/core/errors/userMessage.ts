import { toAppError } from './AppError';

/**
 * Maps any error to copy that is safe to show users. Raw server/exception
 * messages are never displayed — they can leak internals and are not localised.
 */
const MESSAGES = {
  network: 'You appear to be offline. Check your connection and try again.',
  timeout: 'The request took too long. Please try again.',
  cancelled: 'The request was cancelled.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: 'You do not have access to this content.',
  not_found: 'We could not find what you were looking for.',
  validation: 'Something about that request was not right. Please try again.',
  server: 'Our servers are having trouble. Please try again shortly.',
  unknown: 'Something went wrong. Please try again.',
} as const;

export function toUserMessage(error: unknown): string {
  return MESSAGES[toAppError(error).kind];
}
