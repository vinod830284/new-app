import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';

import { CurrentUser, type RequestUser } from '../auth/auth.decorators';
import { validate } from '../common/validate';
import { PrismaService } from '../prisma.service';

const MAX_RECENT = 20;
const recordBody = z.object({ productIds: z.array(z.string().min(1).max(100)).min(1).max(MAX_RECENT) });

@Controller('v1/me/recently-viewed')
export class RecentlyViewedController {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first; products that are inactive or of unapproved sellers are left out. */
  @Get()
  async list(@CurrentUser() user: RequestUser): Promise<string[]> {
    const rows = await this.prisma.recentlyViewed.findMany({
      where: { userId: user.id, product: { status: 'active', seller: { status: 'approved' } } },
      orderBy: [{ viewedAt: 'desc' }, { productId: 'desc' }],
      take: MAX_RECENT,
      select: { productId: true },
    });
    return rows.map(row => row.productId);
  }

  /** The first id is the newest view. Unknown ids are ignored. Keeps the newest 20 per user. */
  @Post()
  @HttpCode(204)
  async record(@CurrentUser() user: RequestUser, @Body() body: unknown): Promise<void> {
    const { productIds } = validate(recordBody, body);
    const unique = [...new Set(productIds)];
    const now = Date.now();
    await this.prisma.$transaction(async tx => {
      const known = new Set((await tx.product.findMany({ where: { id: { in: unique } }, select: { id: true } })).map(p => p.id));
      let offset = 0;
      for (const productId of unique) {
        if (!known.has(productId)) continue;
        const viewedAt = new Date(now - offset++);
        await tx.recentlyViewed.upsert({
          where: { userId_productId: { userId: user.id, productId } },
          create: { userId: user.id, productId, viewedAt },
          update: { viewedAt },
        });
      }
      await tx.$executeRaw`DELETE FROM recently_viewed WHERE user_id = ${user.id} AND product_id NOT IN (
        SELECT product_id FROM recently_viewed WHERE user_id = ${user.id} ORDER BY viewed_at DESC, product_id DESC LIMIT ${MAX_RECENT})`;
    });
  }
}
