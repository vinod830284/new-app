/**
 * Removes sensitive values before data leaves the device (logs, breadcrumbs,
 * crash reports, analytics). Matching is by key name and by value shape so that
 * tokens are caught even when they appear under an unexpected key.
 */
const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|otp|pin\b|cvv|card(number)?|ssn/i;
const BEARER_VALUE = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/g;
const JWT_VALUE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const MAX_DEPTH = 6;

export const REDACTED = '[REDACTED]';

export function redactString(value: string): string {
  return value.replace(BEARER_VALUE, `Bearer ${REDACTED}`).replace(JWT_VALUE, REDACTED);
}

export function redact<T>(value: T, depth = 0): T {
  if (depth > MAX_DEPTH) {
    return '[Truncated]' as T;
  }
  if (typeof value === 'string') {
    return redactString(value) as T;
  }
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) } as T;
  }
  if (Array.isArray(value)) {
    return value.map(item => redact(item, depth + 1)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      output[key] = SENSITIVE_KEY.test(key) ? REDACTED : redact(nested, depth + 1);
    }
    return output as T;
  }
  return value;
}
