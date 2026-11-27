import { env } from '@/core/config/env';
import { getDatabase } from '@/core/database/database';
import { apiClient } from '@/core/network/clients';

import type { AuthRepository } from '../model/authRepository';
import { AuthError } from '../model/errors';
import { createHttpAuthRepository } from './httpAuthRepository';
import { createLocalAuthRepository } from './localAuthRepository';

const local = createLocalAuthRepository(getDatabase);

/** `DATA_SOURCE=api` → the NestJS API; `local` → the encrypted SQLite stand-in. Nothing else changes. */
export const authRepository: AuthRepository =
  env.DATA_SOURCE === 'api' ? createHttpAuthRepository(apiClient) : local;

/**
 * DEV ONLY stand-in for the admin web's seller decision, local data only. With the API, sellers are
 * approved in the admin web (../admin-web), never from the app.
 */
export const devAdmin = {
  decideSellerApplication: (...args: Parameters<typeof local.decideSellerApplication>) =>
    env.DATA_SOURCE === 'api'
      ? Promise.reject(new AuthError('not_allowed', 'Approve sellers in the admin web'))
      : local.decideSellerApplication(...args),
};
export const devAdminAvailable = env.DATA_SOURCE === 'local';

export { seedDemoAccounts } from './demoAccounts';

/** Startup housekeeping (best effort). */
export function purgeExpiredSessions(): Promise<number> {
  return authRepository.purgeSessions();
}
