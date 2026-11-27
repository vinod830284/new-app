import 'reflect-metadata';
import 'dotenv/config';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  const config = env(); // fail fast on a bad environment
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });
  app.useBodyParser('json', { limit: '3mb' }); // product photos are data URIs until S3 uploads
  configureApp(app);
  await app.listen(config.PORT);
  new Logger('Bootstrap').log(`BrandApp API on http://localhost:${config.PORT} (${config.NODE_ENV})`);
}

bootstrap().catch(error => {
  new Logger('Bootstrap').error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
