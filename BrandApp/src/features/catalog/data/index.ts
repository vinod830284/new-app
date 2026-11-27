import { env } from '@/core/config/env';
import { getDatabase } from '@/core/database/database';
import { apiClient } from '@/core/network/clients';
import { getSessionUser } from '@/features/auth';

import type { CatalogRepository } from '../model/catalogRepository';
import type { RecentlyViewedRepository } from '../model/recentlyViewedRepository';
import { createHttpCatalogRepository } from './httpCatalogRepository';
import { createHttpRecentlyViewedRepository } from './httpRecentlyViewedRepository';
import { createLocalRecentlyViewedRepository } from './localRecentlyViewedRepository';
import { createSqliteCatalogRepository } from './sqliteCatalogRepository';

/** `DATA_SOURCE=api` → the NestJS API; `local` → seeded SQLite. */
export const catalogRepository: CatalogRepository =
  env.DATA_SOURCE === 'api'
    ? createHttpCatalogRepository(apiClient)
    : createSqliteCatalogRepository(getDatabase);

const localRecent = createLocalRecentlyViewedRepository(getDatabase);

/** Signed-in user bound here, like the token on the server. */
const localRecentAdapter: RecentlyViewedRepository = {
  list: () => localRecent.list(getSessionUser()),
  record: ids => localRecent.record(getSessionUser(), ids),
};

export const recentlyViewedRepository: RecentlyViewedRepository =
  env.DATA_SOURCE === 'api' ? createHttpRecentlyViewedRepository(apiClient) : localRecentAdapter;

export { seedCatalog } from './catalogSeed';
