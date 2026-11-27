import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { SessionProvider } from '../../auth/session';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

it('signs in with phone + code and lands on the shop', async () => {
  const user = { id: 'u', phone: '+919000000001', displayName: 'Asha Buyer', permissions: ['wishlist:use', 'cart:use'], seller: null };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/v1/auth/refresh') return json({ code: 'session_invalid' }, 401);
      if (url === '/v1/auth/otp')
        return json({ challengeId: 'c1', phone: '+919000000001', codeLength: 6, expiresAt: '', resendAvailableAt: '', devCode: '123456' });
      if (url === '/v1/auth/otp/verify') return json({ status: 'signed_in', user, tokens: { accessToken: 'a' } });
      if (url.startsWith('/v1/products')) return json({ items: [] });
      if (url === '/v1/categories') return json([]);
      if (url.startsWith('/v1/catalog/facets')) return json({ sizes: [], colours: [], brands: [], priceRange: null, ratings: [], inStockCount: 0 });
      if (url === '/v1/cart') return json({ lines: [], totals: { itemCount: 0, subtotalMinor: 0, shippingMinor: 0, totalMinor: 0, freeShippingRemainingMinor: 0 }, currency: 'INR' });
      return json({ code: 'not_found' }, 404);
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <SessionProvider>
          <App />
        </SessionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.change(await screen.findByLabelText('Mobile number'), { target: { value: '90000 00001' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
  expect(await screen.findByText('Development code: 123456')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  expect(await screen.findByText('The Edit')).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
});
