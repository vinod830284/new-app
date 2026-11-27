import { timingSafeEqual } from 'node:crypto';

import { Body, Controller, Get, HttpCode, Logger, Param, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { AdminOnly, Public } from '../auth/auth.decorators';
import { TokensService } from '../auth/tokens.service';
import { ApiError } from '../common/api-error';
import { sha256 } from '../common/ids';
import { validate } from '../common/validate';
import { env } from '../config/env';
import { PrismaService } from '../prisma.service';

const loginBody = z.object({ email: z.string().max(200), password: z.string().max(200) });
const decisionBody = z.object({
  decision: z.enum(['approved', 'rejected', 'suspended']),
  note: z.string().max(500).optional(),
});
const statusQuery = z.enum(['pending', 'approved', 'rejected', 'suspended']).optional();

const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

/**
 * Admin web (local): one admin account from the environment. Production: an admin table with hashed
 * passwords + SSO/MFA, behind a separate host. Decisions are logged (audit).
 */
@Controller('v1/admin')
export class AdminController {
  private readonly audit = new Logger('AdminAudit');

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    const { email, password } = validate(loginBody, body, 'not_allowed');
    const ok = same(email.toLowerCase(), env().ADMIN_EMAIL.toLowerCase()) && same(password, env().ADMIN_PASSWORD);
    if (!ok) throw new ApiError('not_allowed');
    return { accessToken: this.tokens.signAdmin(env().ADMIN_EMAIL), expiresInSeconds: 3600 };
  }

  @AdminOnly()
  @Get('seller-applications')
  async list(@Query('status') rawStatus?: string) {
    const status = validate(statusQuery, rawStatus || undefined);
    const sellers = await this.prisma.seller.findMany({
      where: { userId: { not: null }, ...(status ? { status } : {}) },
      include: { user: true },
      orderBy: { appliedAt: 'desc' },
      take: 200,
    });
    return sellers.map(seller => ({
      userId: seller.userId,
      displayName: seller.user?.displayName ?? '',
      phone: seller.user?.phone ?? '',
      storeName: seller.displayName,
      status: seller.status,
      appliedAt: seller.appliedAt.toISOString(),
    }));
  }

  @AdminOnly()
  @Post('seller-applications/:userId/decision')
  @HttpCode(204)
  async decide(@Param('userId') userId: string, @Body() body: unknown, @Req() req: { admin: { email: string } }) {
    const { decision, note } = validate(decisionBody, body);
    const seller = await this.prisma.seller.findUnique({ where: { userId } });
    if (!seller) throw new ApiError('not_found');
    await this.prisma.seller.update({
      where: { id: seller.id },
      data: { status: decision, decidedAt: new Date(), decisionNote: note ?? null },
    });
    this.audit.log(`${req.admin.email} set seller ${seller.id} (user ${userId}) to ${decision}`);
  }
}
