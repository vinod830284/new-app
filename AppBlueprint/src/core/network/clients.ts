import { env } from '@/core/config/env';

import { createHttpClient } from './httpClient';

/**
 * One client per backend service. Adding a service = adding a client here plus
 * its base URL to the env contract; features never hard-code hosts.
 */
export const apiClient = createHttpClient({
  name: 'api',
  baseUrl: env.API_BASE_URL,
  timeoutMs: env.HTTP_TIMEOUT_MS,
  authenticated: true,
});

/** App-config service: unauthenticated, short timeout so app start is never blocked for long. */
export const configClient = createHttpClient({
  name: 'config',
  baseUrl: env.CONFIG_API_URL,
  timeoutMs: 5_000,
  authenticated: false,
});
