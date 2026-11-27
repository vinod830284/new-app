import type { z } from 'zod';

import { ApiError, type ErrorCode } from './api-error';

/** Parse untrusted input; failures become `{ code }` (default `invalid`). */
export function validate<S extends z.ZodType>(schema: S, value: unknown, code: ErrorCode = 'invalid'): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(code);
  return result.data;
}
