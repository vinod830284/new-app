import { Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common';

import { CurrentUser, type RequestUser } from '../auth/auth.decorators';
import { VISIBLE } from '../catalog/catalog.service';
import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma.service';

@Controller('v1/wishlist')
export class WishlistController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: RequestUser): Promise<string[]> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { productId: true },
    });
    return rows.map(row => row.productId);
  }

  @Put(':productId')
  @HttpCode(204)
  async add(@CurrentUser() user: RequestUser, @Param('productId') productId: string): Promise<void> {
    const product = await this.prisma.product.findFirst({ where: { AND: [VISIBLE, { id: productId }] } });
    if (!product) throw new ApiError('not_found');
    await this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId: user.id, productId } },
      create: { userId: user.id, productId },
      update: {},
    });
  }

  @Delete(':productId')
  @HttpCode(204)
  async remove(@CurrentUser() user: RequestUser, @Param('productId') productId: string): Promise<void> {
    await this.prisma.wishlistItem.deleteMany({ where: { userId: user.id, productId } });
  }
}
