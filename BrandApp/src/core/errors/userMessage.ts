import { t } from '@/core/i18n/i18n';

import { toAppError } from './AppError';

/**
 * Maps any error to translated copy that is safe to show users. Raw server/exception
 * messages are never displayed — they can leak internals and are not localised.
 */
export function toUserMessage(error: unknown): string {
  return t(`errors.${toAppError(error).kind}`);
}
