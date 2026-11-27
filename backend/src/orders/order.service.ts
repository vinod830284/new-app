import { Injectable } from '@nestjs/common';

import { ApiError } from '../common/api-error';
import { newId } from '../common/ids';
import { computeTotals, money } from '../common/money';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { readCartLines } from './cart.service';

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;

type OrderWithItems = Prisma.OrderGetPayload<{ include: { items: true } }>;

function toOrder(order: OrderWithItems) {
  return {
    id: order.id,
    status: order.status,
    paymentMethod: order.paymentMethod,
    placedAt: order.placedAt.toISOString(),
    items: [...order.items]
      .sort((a, b) => a.position - b.position)
      .map(item => ({
        variantId: item.variantId,
        productId: item.productId,
        title: item.title,
        sellerName: item.sellerName,
        size: item.size,
        colour: item.colour,
        unitPrice: money(item.unitPriceMinor, order.currency),
        quantity: item.quantity,
        lineTotal: money(item.lineTotalMinor, order.currency),
      })),
    subtotal: money(order.subtotalMinor, order.currency),
    shipping: money(order.shippingMinor, order.currency),
    total: money(order.totalMinor, order.currency),
    shipTo: order.shipTo,
  };
}

@Injectable()
export class OrderService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * One transaction: idempotency, address ownership, current prices, the buyer's expected total,
   * compare-and-set stock, a snapshot of items + address, and removal of only the purchased lines.
   */
  async placeOrder(userId: string, input: { addressId: string; idempotencyKey: string; expectedTotalMinor: number }) {
    if (!IDEMPOTENCY_KEY.test(input.idempotencyKey)) throw new ApiError('checkout_unavailable');
    const run = () =>
      this.prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'order:' + userId}))`;
        const existing = await tx.order.findUnique({
          where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
        });
        if (existing) return existing.id;

        const address = await tx.address.findFirst({ where: { id: input.addressId, userId } });
        if (!address) throw new ApiError('address_required');

        const lines = await readCartLines(tx, userId);
        if (lines.length === 0) throw new ApiError('cart_empty');
        const short = lines.filter(line => line.stock < line.quantity).map(line => line.variantId);
        if (short.length) throw new ApiError('out_of_stock', { variantIds: short });

        const totals = computeTotals(lines);
        if (input.expectedTotalMinor !== totals.totalMinor) throw new ApiError('price_changed');

        const id = newId('ord');
        await tx.order.create({
          data: {
            id,
            userId,
            status: 'placed',
            paymentMethod: 'cod',
            idempotencyKey: input.idempotencyKey,
            subtotalMinor: totals.subtotalMinor,
            shippingMinor: totals.shippingMinor,
            totalMinor: totals.totalMinor,
            currency: lines[0]!.currency,
            shipTo: {
              fullName: address.fullName,
              phone: address.phone,
              line1: address.line1,
              ...(address.line2 ? { line2: address.line2 } : {}),
              city: address.city,
              state: address.state,
              pincode: address.pincode,
            },
          },
        });
        for (const [position, line] of lines.entries()) {
          const taken = await tx.productVariant.updateMany({
            where: { id: line.variantId, stock: { gte: line.quantity } },
            data: { stock: { decrement: line.quantity } },
          });
          if (taken.count !== 1) throw new ApiError('out_of_stock', { variantIds: [line.variantId] });
          await tx.orderItem.create({
            data: {
              id: newId('itm'),
              orderId: id,
              variantId: line.variantId,
              productId: line.productId,
              sellerId: line.sellerId,
              title: line.title,
              sellerName: line.sellerName,
              size: line.size,
              colour: line.colour,
              unitPriceMinor: line.unitPriceMinor,
              quantity: line.quantity,
              lineTotalMinor: line.unitPriceMinor * line.quantity,
              position,
            },
          });
        }
        await tx.cartItem.deleteMany({ where: { userId, variantId: { in: lines.map(line => line.variantId) } } });
        return id;
      });

    let orderId: string;
    try {
      orderId = await run();
    } catch (error) {
      // Two requests with the same key raced past the lookup: the unique index wins, return that order.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') orderId = await run();
      else throw error;
    }
    const order = await this.getOrder(userId, orderId);
    return order;
  }

  async listOrders(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
      take: 100,
      include: { items: { orderBy: { position: 'asc' } } },
    });
    return orders.map(order => ({
      id: order.id,
      status: order.status,
      placedAt: order.placedAt.toISOString(),
      total: money(order.totalMinor, order.currency),
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      firstItemTitle: order.items[0]?.title ?? '',
    }));
  }

  async getOrder(userId: string, id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, userId }, include: { items: true } });
    if (!order) throw new ApiError('not_found');
    return toOrder(order);
  }
}
