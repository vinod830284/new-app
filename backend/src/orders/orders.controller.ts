import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';

import { CurrentUser, type RequestUser } from '../auth/auth.decorators';
import { validate } from '../common/validate';
import { AddressService } from './address.service';
import { CartService } from './cart.service';
import { OrderService } from './order.service';

const addBody = z.object({ variantId: z.string().min(1).max(200), quantity: z.number().int().optional() });
const qtyBody = z.object({ quantity: z.number().int() });
const placeBody = z.object({ addressId: z.string().min(1).max(100), expectedTotalMinor: z.number().int().min(0) });

@Controller('v1')
export class OrdersController {
  constructor(
    private readonly cart: CartService,
    private readonly addresses: AddressService,
    private readonly orders: OrderService,
  ) {}

  @Get('cart')
  getCart(@CurrentUser() user: RequestUser) {
    return this.cart.getCart(user.id);
  }

  @Post('cart/items')
  @HttpCode(200)
  addItem(@CurrentUser() user: RequestUser, @Body() body: unknown) {
    const input = validate(addBody, body, 'quantity_invalid');
    return this.cart.addItem(user.id, input.variantId, input.quantity ?? 1);
  }

  @Put('cart/items/:variantId')
  setQuantity(@CurrentUser() user: RequestUser, @Param('variantId') variantId: string, @Body() body: unknown) {
    return this.cart.setQuantity(user.id, variantId, validate(qtyBody, body, 'quantity_invalid').quantity);
  }

  @Get('addresses')
  listAddresses(@CurrentUser() user: RequestUser) {
    return this.addresses.list(user.id);
  }

  @Post('addresses')
  createAddress(@CurrentUser() user: RequestUser, @Body() body: unknown) {
    return this.addresses.save(user.id, body);
  }

  @Put('addresses/:addressId')
  updateAddress(@CurrentUser() user: RequestUser, @Param('addressId') id: string, @Body() body: unknown) {
    return this.addresses.save(user.id, body, id);
  }

  @Delete('addresses/:addressId')
  @HttpCode(204)
  async deleteAddress(@CurrentUser() user: RequestUser, @Param('addressId') id: string): Promise<void> {
    await this.addresses.remove(user.id, id);
  }

  @Post('addresses/:addressId/default')
  @HttpCode(204)
  async setDefault(@CurrentUser() user: RequestUser, @Param('addressId') id: string): Promise<void> {
    await this.addresses.setDefault(user.id, id);
  }

  @Get('orders')
  listOrders(@CurrentUser() user: RequestUser) {
    return this.orders.listOrders(user.id);
  }

  @Post('orders')
  placeOrder(
    @CurrentUser() user: RequestUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: unknown,
  ) {
    const input = validate(placeBody, body, 'address_required');
    return this.orders.placeOrder(user.id, { ...input, idempotencyKey: idempotencyKey ?? '' });
  }

  @Get('orders/:orderId')
  getOrder(@CurrentUser() user: RequestUser, @Param('orderId') id: string) {
    return this.orders.getOrder(user.id, id);
  }
}
