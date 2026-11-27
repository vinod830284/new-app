import { getDatabaseInfo, type DatabaseInfo } from '@/core/database/database';

/** Developer diagnostics shown on the Settings screen in __DEV__ builds only. */
export function getLocalDataDiagnostics(): Promise<DatabaseInfo> {
  return getDatabaseInfo();
}
