/**
 * Admin API client. The admin token lives in memory only (never localStorage): a reload signs out.
 * Production: httpOnly session cookie from an SSO login on a separate admin host.
 */
export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type Decision = Exclude<SellerStatus, 'pending'>;

export interface Application {
  userId: string;
  displayName: string;
  phone: string;
  storeName: string;
  status: SellerStatus;
  appliedAt: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

let token: string | null = null;
export const isSignedIn = () => token !== null;
export const signOut = () => {
  token = null;
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401 || res.status === 403) {
    if (path !== '/v1/admin/login') token = null;
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    throw new ApiError(res.status, body.code ?? 'server_error');
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export async function login(email: string, password: string): Promise<void> {
  const result = await call<{ accessToken: string }>('/v1/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  token = result.accessToken;
}

export const listApplications = (status?: SellerStatus) =>
  call<Application[]>(`/v1/admin/seller-applications${status ? `?status=${status}` : ''}`);

export const decide = (userId: string, decision: Decision, note?: string) =>
  call<void>(`/v1/admin/seller-applications/${encodeURIComponent(userId)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, ...(note ? { note } : {}) }),
  });

export function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'not_allowed') return 'Wrong email or password.';
    if (error.code === 'rate_limited') return 'Too many attempts. Wait a minute and try again.';
    if (error.status === 401 || error.status === 403) return 'Your session ended. Sign in again.';
    if (error.code === 'not_found') return 'That application no longer exists.';
  }
  return 'Something went wrong. Check that the API is running and try again.';
}
