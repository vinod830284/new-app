import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { signOut } from './api';

const pending = {
  userId: 'usr_demo_pending',
  displayName: 'Meera Pending',
  phone: '+919000000003',
  storeName: 'Pending Looms',
  status: 'pending',
  appliedAt: '2026-10-01T00:00:00.000Z',
};

function mockApi(handler: (url: string, init?: RequestInit) => { status: number; body?: unknown }) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const { status, body } = handler(url, init);
      return new Response(body === undefined ? null : JSON.stringify(body), { status });
    }),
  );
  return calls;
}

afterEach(() => {
  cleanup();
  signOut();
  vi.unstubAllGlobals();
});

describe('admin web', () => {
  it('shows a clear message for wrong credentials', async () => {
    mockApi(() => ({ status: 403, body: { code: 'not_allowed' } }));
    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Wrong email or password.');
  });

  it('signs in, lists pending applications and approves one with a note', async () => {
    let decided = false;
    const calls = mockApi((url, init) => {
      if (url === '/v1/admin/login') return { status: 200, body: { accessToken: 'tkn', expiresInSeconds: 3600 } };
      if (url.includes('/decision')) {
        decided = true;
        return { status: 204 };
      }
      return { status: 200, body: decided ? [] : [pending] };
    });
    render(<App />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@brandapp.local' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Pending Looms')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Note for Pending Looms'), { target: { value: 'KYC ok' } });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(screen.getByText('No pending applications.')).toBeTruthy());

    const decision = calls.find(c => c.url.includes('/decision'))!;
    expect(decision.url).toBe('/v1/admin/seller-applications/usr_demo_pending/decision');
    expect(JSON.parse(String(decision.init?.body))).toEqual({ decision: 'approved', note: 'KYC ok' });
    expect((decision.init?.headers as Record<string, string>).Authorization).toBe('Bearer tkn');
  });
});
