/**
 * Minimal fetch double. Routes are matched in order by method + URL substring/regex.
 * Only the Response surface used by httpClient (status, ok, text) is implemented.
 */
export interface MockRoute {
  method?: string;
  url: string | RegExp;
  status?: number;
  body?: unknown;
  /** Return a fresh response per call (e.g. first 401, then 200). */
  respond?: (call: { url: string; init: RequestInit; callIndex: number }) => {
    status: number;
    body?: unknown;
  };
}

export interface MockResponse {
  status: number;
  ok: boolean;
  text: () => Promise<string>;
}

export function jsonResponse(status: number, body?: unknown): MockResponse {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  };
}

export function mockFetch(routes: MockRoute[]): jest.Mock {
  const counts = new Map<MockRoute, number>();
  const fn = jest.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const route = routes.find(
      candidate =>
        (candidate.method ?? 'GET') === method &&
        (typeof candidate.url === 'string' ? url.includes(candidate.url) : candidate.url.test(url)),
    );
    if (!route) {
      throw new TypeError(`Network request failed (no mock for ${method} ${url})`);
    }
    const callIndex = counts.get(route) ?? 0;
    counts.set(route, callIndex + 1);
    const result = route.respond
      ? route.respond({ url, init, callIndex })
      : { status: route.status ?? 200, body: route.body };
    return jsonResponse(result.status, result.body);
  });
  globalThis.fetch = fn as unknown as typeof fetch;
  return fn;
}
