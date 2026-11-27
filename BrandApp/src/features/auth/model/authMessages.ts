import { t } from '@/core/i18n/i18n';
import { toUserMessage } from '@/core/errors/userMessage';

import { isAuthError } from './errors';

/** User-facing text for an auth failure (translated). Never reveals whether a number has an account. */
export function authErrorMessage(error: unknown): string {
  return isAuthError(error) ? t(`auth.errors.${error.code}`) : toUserMessage(error);
}
