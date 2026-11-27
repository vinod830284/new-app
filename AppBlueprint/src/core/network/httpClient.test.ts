import { z } from 'zod';

import { AppError } from '@/core/errors/AppError';
import { mockFetch } from '@/test/mockFetch';

import { buildUrl, configureHttpAuth, createHttpClient, type HttpAuthHandlers } from './httpClient';

const client = createHttpClient({
  name: 'test',
  baseUrl: 'https://api.test/',
  timeoutMs: 1_000,
  authenticated: true,
});
const itemSchema = z.object({ id: z.number() });

function authHandlers(overrides: Partial<HttpAuthHandlers> = {}): HttpAuthHandlers {
  return {
    getAccessToken: () => 'old-token',
    refreshAccessToken: jest.fn(async () => 'new-token'),
    onSessionExpired: jest.fn(),
    ...overrides,
  };
}

afterEach(() => configureHttpAuth(null));

describe('buildUrl', () => {
  it('joins paths and encodes query params, skipping undefined', () => {
    expect(buildUrl('https://api.test/', '/items', { q: 'a b', page: 2, empty: undefined })).toBe(
      'https://api.test/items?q=a%20b&page=2',
    );
  });
});

describe('httpClient', () => {
  it('returns schema-validated data', async () => {
    mockFetch([{ url: '/items/1', body: { id: 1, extra: 'ignored' } }]);
    await expect(client.request('/items/1', { schema: itemSchema })).resolves.toEqual({ id: 1 });
  });

  it('rejects responses that do not match the contract', async () => {
    mockFetch([{ url: '/items/1', body: { id: 'not-a-number' } }]);
    await expect(client.request('/items/1', { schema: itemSchema })).rejects.toMatchObject({
      kind: 'validation',
    });
  });

  it.each([
    [404, 'not_found'],
    [403, 'forbidden'],
    [422, 'validation'],
    [503, 'server'],
  ])('maps HTTP %d to AppError kind %s', async (status, kind) => {
    mockFetch([{ url: '/items', status, body: {} }]);
    await expect(client.request('/items', { schema: itemSchema })).rejects.toMatchObject({
      kind,
      status,
    });
  });

  it('maps transport failures to a retryable network error', async () => {
    mockFetch([]);
    const error = await client.request('/items', { schema: itemSchema }).catch(e => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.kind).toBe('network');
    expect(error.isRetryable).toBe(true);
  });

  it('times out slow requests', async () => {
    jest.useFakeTimers();
    globalThis.fetch = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    ) as unknown as typeof fetch;
    const pending = client.request('/slow', { schema: itemSchema, timeoutMs: 50 });
    jest.advanceTimersByTime(60);
    await expect(pending).rejects.toMatchObject({ kind: 'timeout' });
    jest.useRealTimers();
  });

  it('sends the bearer token when auth is configured', async () => {
    configureHttpAuth(authHandlers());
    const fetchMock = mockFetch([{ url: '/me', body: { id: 1 } }]);
    await client.request('/me', { schema: itemSchema });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer old-token');
  });

  it('refreshes ONCE for concurrent 401s, then retries each request with the new token', async () => {
    const handlers = authHandlers();
    configureHttpAuth(handlers);
    const fetchMock = mockFetch([
      {
        url: '/items',
        respond: ({ init }) =>
          (init.headers as Record<string, string>).Authorization === 'Bearer new-token'
            ? { status: 200, body: { id: 7 } }
            : { status: 401 },
      },
    ]);

    const results = await Promise.all([
      client.request('/items', { schema: itemSchema }),
      client.request('/items', { schema: itemSchema }),
      client.request('/items', { schema: itemSchema }),
    ]);

    expect(results).toEqual([{ id: 7 }, { id: 7 }, { id: 7 }]);
    expect(handlers.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('expires the session when the refresh fails', async () => {
    const handlers = authHandlers({ refreshAccessToken: jest.fn(async () => null) });
    configureHttpAuth(handlers);
    mockFetch([{ url: '/items', status: 401 }]);
    await expect(client.request('/items', { schema: itemSchema })).rejects.toMatchObject({
      kind: 'unauthorized',
    });
    expect(handlers.onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('does not attempt refresh for unauthenticated requests', async () => {
    const handlers = authHandlers();
    configureHttpAuth(handlers);
    mockFetch([{ url: '/login', method: 'POST', status: 401 }]);
    await expect(
      client.request('/login', {
        method: 'POST',
        body: {},
        schema: itemSchema,
        authenticated: false,
      }),
    ).rejects.toMatchObject({ kind: 'unauthorized' });
    expect(handlers.refreshAccessToken).not.toHaveBeenCalled();
  });
});
