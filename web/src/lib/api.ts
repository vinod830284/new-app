import { z } from 'zod';

import { authResult } from './schemas';

/**
 * HTTP client for the BrandApp API (same contract as the mobile app).
 * - Access token in MEMORY only. The refresh token is an httpOnly cookie the page can't read
 *   (`X-Client: web` tells the API to use the cookie).
 * - 401 → one shared refresh, then the request is retried once.
 * - Every response is validated with zod.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly variantIds: string[] = [],
  ) {
    super(code);
  }
}

let accessToken: string | null = null;
let onExpired: (() => void) | null = null;
let refreshing: Promise<string | null> | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const onSessionExpired = (handler: () => void) => {
  onExpired = handler;
};

/** Uses the httpOnly cookie. Shared by concurrent 401s (single flight). */
export function refreshSession(): Promise<string | null> {
  refreshing ??= fetch('/v1/auth/refresh', { method: 'POST', headers: { 'X-Client': 'web' }, credentials: 'same-origin' })
    .then(async res => {
      if (!res.ok) return null;
      const body = authResult.parse(await res.json());
      accessToken = body.tokens.accessToken;
      return body;
    })
    .then(body => (body ? body.tokens.accessToken : null))
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

interface Options<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | string[]>;
  headers?: Record<string, string>;
  schema?: z.ZodType<T>;
  auth?: boolean;
}

export async function api<T = void>(path: string, options: Options<T> = {}): Promise<T> {
  const { method = 'GET', body, query, headers, schema, auth = true } = options;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || (Array.isArray(value) && value.length === 0) || value === '') continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const url = params.size ? `${path}?${params}` : path;

  const send = (token: string | null) =>
    fetch(url, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Client': 'web',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let res = await send(accessToken);
  if (res.status === 401 && auth) {
    const fresh = await refreshSession();
    if (!fresh) {
      accessToken = null;
      onExpired?.();
      throw new ApiError(401, 'session_invalid');
    }
    res = await send(fresh);
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { code?: string; variantIds?: string[] };
    throw new ApiError(res.status, err.code ?? 'server_error', err.variantIds ?? []);
  }
  if (res.status === 204 || !schema) return undefined as T;
  return schema.parse(await res.json());
}
