import { z } from 'zod';

import { isAppError } from '@/core/errors/AppError';
import { toUserMessage } from '@/core/errors/userMessage';

export const loginFormSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type LoginFormErrors = Partial<Record<keyof LoginFormValues, string>>;

export function validateLoginForm(
  values: LoginFormValues,
): { ok: true; data: LoginFormValues } | { ok: false; errors: LoginFormErrors } {
  const result = loginFormSchema.safeParse(values);
  if (result.success) {
    return { ok: true, data: result.data };
  }
  const errors: LoginFormErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === 'username' || field === 'password') && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { ok: false, errors };
}

/** Login failures with a 4xx status mean wrong credentials, not a generic error. */
export function loginErrorMessage(error: unknown): string {
  if (isAppError(error) && (error.status === 400 || error.status === 401)) {
    return 'Incorrect username or password.';
  }
  return toUserMessage(error);
}
