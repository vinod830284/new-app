import { z } from 'zod';

import { AppError, errorKindFromStatus } from '@/core/errors/AppError';
import { createLogger } from '@/core/monitoring/logger';

/**
 * Thin, typed HTTP client on top of fetch.
 *
 * Responsibilities (and nothing else):
 *  - base URL + query-string building, JSON encoding
 *  - per-request timeout and caller cancellation (AbortSignal from TanStack Query)
 *  - bearer-token injection and a SINGLE-FLIGHT refresh on 401: N concurrent
 *    401s trigger exactly one refresh, then each request is retried once
 *  - mapping every failure to a typed AppError
 *  - runtime validation of every response with a zod schema, so the rest of the
 *    app can trust the types it receives
 *
 * Retries for transient failures are intentionally NOT done here — TanStack
 * Query owns retry policy (core/query/queryClient.ts) to avoid retry multiplication.
 *
 * Auth is injected via `configureHttpAuth` (dependency inversion): core/ never
 * imports the auth feature.
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type QueryParams = Record<string, string | number | boolean | undefined>;

export interface RequestOptions<T> {
  method?: HttpMethod;
  query?: QueryParams;
  body?: unknown;
  headers?: Record<string, string>;
  /** Runtime contract for the response body. */
  schema: z.ZodType<T>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Attach the bearer token and handle 401 refresh. Defaults to the client setting. */
  authenticated?: boolean;
}

export interface HttpAuthHandlers {
  getAccessToken: () => string | null;
  /** Returns the new access token, or null when the session cannot be refreshed. */
  refreshAccessToken: () => Promise<string | null>;
  onSessionExpired: () => void;
}

export interface HttpClientConfig {
  name: string;
  baseUrl: string;
  timeoutMs: number;
  authenticated: boolean;
}

export interface HttpClient {
  request<T>(path: string, options: RequestOptions<T>): Promise<T>;
}

let authHandlers: HttpAuthHandlers | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function configureHttpAuth(handlers: HttpAuthHandlers | null): void {
  authHandlers = handlers;
  refreshInFlight = null;
}

function refreshOnce(handlers: HttpAuthHandlers): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = handlers
      .refreshAccessToken()
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

const errorBodySchema = z.object({
  code: z.string().max(64).optional(),
  variantIds: z.array(z.string().max(200)).max(100).optional(),
});

/** The API's `{ code, variantIds? }` error body; anything else (HTML, empty) → {}. */
async function readErrorBody(response: Response): Promise<z.infer<typeof errorBodySchema>> {
  try {
    const parsed = errorBodySchema.safeParse(JSON.parse(await response.text()));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function buildUrl(baseUrl: string, path: string, query?: QueryParams): string {
  const url = `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  if (!query) {
    return url;
  }
  const search = Object.entries(query)
    .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return search ? `${url}?${search}` : url;
}

export function createHttpClient(config: HttpClientConfig): HttpClient {
  const log = createLogger(`http:${config.name}`);

  async function send<T>(
    path: string,
    options: RequestOptions<T>,
    token: string | null,
  ): Promise<Response> {
    const method = options.method ?? 'GET';
    const url = buildUrl(config.baseUrl, path, options.query);

    // Combine caller cancellation with our timeout into one signal.
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs ?? config.timeoutMs);
    const onCallerAbort = () => controller.abort();
    if (options.signal?.aborted) {
      controller.abort();
    }
    options.signal?.addEventListener('abort', onCallerAbort);

    const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const startedAt = Date.now();
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
      log.debug(`${method} ${path} → ${response.status}`, { durationMs: Date.now() - startedAt });
      return response;
    } catch (error) {
      if (timedOut) {
        throw new AppError('timeout', `${method} ${path} timed out`, { cause: error });
      }
      if (controller.signal.aborted) {
        throw new AppError('cancelled', `${method} ${path} was cancelled`, { cause: error });
      }
      throw new AppError('network', `${method} ${path} failed: network error`, { cause: error });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  async function parse<T>(path: string, response: Response, schema: z.ZodType<T>): Promise<T> {
    const text = await response.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch (error) {
      throw new AppError('server', `${path}: response is not valid JSON`, {
        status: response.status,
        cause: error,
      });
    }
    const result = schema.safeParse(body);
    if (!result.success) {
      // Log the *shape* problem, never the payload (may contain PII).
      log.error(`${path}: response failed schema validation`, result.error, {
        issues: result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`),
      });
      // Already reported above (log.error); 'contract' tells callers it is a bug, not bad input.
      throw new AppError('contract', `${path}: unexpected response shape`, {
        status: response.status,
      });
    }
    return result.data;
  }

  return {
    async request<T>(path: string, options: RequestOptions<T>): Promise<T> {
      const useAuth = (options.authenticated ?? config.authenticated) && authHandlers !== null;
      const handlers = useAuth ? authHandlers : null;

      let response = await send(path, options, handlers?.getAccessToken() ?? null);

      if (response.status === 401 && handlers) {
        const newToken = await refreshOnce(handlers);
        if (!newToken) {
          handlers.onSessionExpired();
          throw new AppError('unauthorized', 'Session expired', { status: 401 });
        }
        response = await send(path, options, newToken);
        if (response.status === 401) {
          handlers.onSessionExpired();
          throw new AppError('unauthorized', 'Session expired', { status: 401 });
        }
      }

      if (!response.ok) {
        const kind = errorKindFromStatus(response.status);
        const body = await readErrorBody(response);
        log.warn(`${options.method ?? 'GET'} ${path} failed`, {
          status: response.status,
          code: body.code,
        });
        throw new AppError(kind, `${path} failed with status ${response.status}`, {
          status: response.status,
          serverCode: body.code,
          variantIds: body.variantIds,
        });
      }

      return parse(path, response, options.schema);
    },
  };
}
