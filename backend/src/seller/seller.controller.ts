import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';

import { CurrentUser, type RequestUser } from '../auth/auth.decorators';
import { validate } from '../common/validate';
import { productStatus } from './product-rules';
import { SellerService } from './seller.service';

const statusBody = z.object({ status: productStatus });
const stockBody = z.object({ stock: z.number().int().min(0).max(9999) });

@Controller('v1/seller')
export class SellerController {
  constructor(private readonly seller: SellerService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: RequestUser) {
    return this.seller.getDashboard(user.id);
  }

  @Get('products')
  products(@CurrentUser() user: RequestUser, @Query('status') status?: string) {
    return this.seller.listProducts(user.id, status ? validate(productStatus, status) : undefined);
  }

  @Post('products')
  create(@CurrentUser() user: RequestUser, @Body() body: unknown) {
    return this.seller.saveProduct(user.id, body);
  }

  @Get('products/:productId')
  product(@CurrentUser() user: RequestUser, @Param('productId') id: string) {
    return this.seller.getProduct(user.id, id);
  }

  @Put('products/:productId')
  update(@CurrentUser() user: RequestUser, @Param('productId') id: string, @Body() body: unknown) {
    return this.seller.saveProduct(user.id, body, id);
  }

  @Post('products/:productId/status')
  @HttpCode(200)
  setStatus(@CurrentUser() user: RequestUser, @Param('productId') id: string, @Body() body: unknown) {
    return this.seller.setStatus(user.id, id, validate(statusBody, body).status);
  }

  @Put('variants/:variantId/stock')
  @HttpCode(204)
  async setStock(@CurrentUser() user: RequestUser, @Param('variantId') id: string, @Body() body: unknown): Promise<void> {
    await this.seller.setStock(user.id, id, validate(stockBody, body).stock);
  }

  @Get('orders')
  orders(@CurrentUser() user: RequestUser) {
    return this.seller.listReceivedOrders(user.id);
  }

  @Get('orders/:orderId')
  order(@CurrentUser() user: RequestUser, @Param('orderId') id: string) {
    return this.seller.getReceivedOrder(user.id, id);
  }

  @Post('orders/:orderId/ship')
  @HttpCode(200)
  ship(@CurrentUser() user: RequestUser, @Param('orderId') id: string) {
    return this.seller.markShipped(user.id, id);
  }
}
