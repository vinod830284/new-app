import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { Controller, Get, Headers, Res } from '@nestjs/common';
import type { Response } from 'express';

import { Public } from '../auth/auth.decorators';

/**
 * GET /v1/app-config. Local: serves the app repo's config/app-config.json (the same file the app
 * bundles). Production: stored per environment and SIGNED (JWS) so the app can verify it.
 */
const CONFIG_PATH = resolve(process.env.APP_CONFIG_PATH ?? resolve(__dirname, '../../../BrandApp/config/app-config.json'));

@Public()
@Controller('v1/app-config')
export class AppConfigController {
  @Get()
  get(@Headers('if-none-match') ifNoneMatch: string | undefined, @Res() res: Response): void {
    const body = readFileSync(CONFIG_PATH, 'utf8');
    const etag = `"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    if (ifNoneMatch === etag) {
      res.status(304).end();
      return;
    }
    res.type('application/json').send(body);
  }
}
