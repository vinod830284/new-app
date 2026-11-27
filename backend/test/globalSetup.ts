import { execSync } from 'node:child_process';

import { config } from 'dotenv';

/** Bring the test database to the latest migration once per run. */
export default function globalSetup(): void {
  config({ quiet: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL missing (see .env.example)');
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
}
