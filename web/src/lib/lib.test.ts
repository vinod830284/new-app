import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { api, ApiError, setAccessToken } from './api';
import { formatMoney, parseRupees } from './format';

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

describe('parseRupees (string maths, never floats)', () => {
  it.each([
    ['1299', 129900],
    ['1,299.50', 129950],
    ['₹ 0.05', 5],
    ['2499.9', 249990],
  ])('%s → %i paise', (input, paise) => expect(parseRupees(input)).toBe(paise));
  it.each(['', '0', 'abc', '12.345', '-5', '1e3'])('rejects %s', input => expect(parseRupees(input)).toBeNull());
  it('formats INR', () => expect(formatMoney(129950)).toBe('₹1,299.50'));
});

describe('api client', () => {
  it('refreshes ONCE for concurrent 401s, retries with the new token, and sends X-Client: web', async () => {
    let refreshes = 0;
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const headers = init.headers as Record<string, string>;
        expect(headers['X-Client']).toBe('web');
        if (url === '/v1/auth/refresh') {
          refreshes++;
          await new Promise(r => setTimeout(r, 10));
          return new Response(
            JSON.stringify({
              user: { id: 'u', phone: '+919000000001', displayName: 'A', permissions: [], seller: null },
              tokens: { accessToken: 'fresh' },
            }),
            { status: 200 },
          );
        }
        seen.push(headers.Authorization ?? '');
        return headers.Authorization === 'Bearer fresh'
          ? new Response(JSON.stringify({ ok: true }), { status: 200 })
          : new Response(JSON.stringify({ code: 'session_invalid' }), { status: 401 });
      }),
    );
    setAccessToken('stale');
    const schema = z.object({ ok: z.boolean() });
    const results = await Promise.all([api('/v1/a', { schema }), api('/v1/b', { schema }), api('/v1/c', { schema })]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshes).toBe(1);
    expect(seen.filter(h => h === 'Bearer fresh')).toHaveLength(3);
  });

  it('turns error bodies into ApiError with the contract code and variant ids', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'out_of_stock', variantIds: ['v1'] }), { status: 409 })));
    const error = await api('/v1/orders', { method: 'POST', body: {} }).catch(e => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'out_of_stock', variantIds: ['v1'] });
  });

  it('rejects responses that do not match the contract', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: 'yes' }), { status: 200 })));
    await expect(api('/v1/x', { schema: z.object({ ok: z.boolean() }) })).rejects.toThrow();
  });
});
