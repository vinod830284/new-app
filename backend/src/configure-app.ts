import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';

import { env } from './config/env';

/** Shared by main.ts and the e2e tests, so tests run the real HTTP setup. */
export function configureApp(app: INestApplication): void {
  app.use(helmet());
  app.enableCors({ origin: env().CORS_ORIGINS, credentials: false });
  app.enableShutdownHooks();
  const http = app.getHttpAdapter().getInstance();
  http.disable('x-powered-by');
  http.set('trust proxy', 1);
}
