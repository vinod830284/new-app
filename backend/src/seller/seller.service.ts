import { Injectable } from '@nestjs/common';

import { ApiError } from '../common/api-error';
import { newId } from '../common/ids';
import { money } from '../common/money';
import { validate } from '../common/validate';
import type { ProductStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { productWriteSchema, type ProductWrite } from './product-rules';

export const MAX_LISTED_PRODUCTS = 100;

@Injectable()
export class SellerService {
  constructor(private readonly prisma: PrismaService) {}

  /** The caller's APPROVED seller profile, from the token user. Anything else → not_allowed. */
  async sellerFor(userId: string): Promise<{ id: string; storeName: string }> {
    const seller = await this.prisma.seller.findUnique({ where: { userId } });
    if (!seller || seller.status !== 'approved') throw new ApiError('not_allowed');
    return { id: seller.id, storeName: seller.displayName };
  }

  async getDashboard(userId: string) {
    const seller = await this.sellerFor(userId);
    const [counts, stock, open, revenue] = await Promise.all([
      this.prisma.product.groupBy({ by: ['status'], where: { sellerId: seller.id }, _count: { _all: true } }),
      this.prisma.productVariant.aggregate({ where: { product: { sellerId: seller.id } }, _sum: { stock: true } }),
      this.prisma.orderItem.findMany({
        where: { sellerId: seller.id, fulfilment: 'pending', order: { status: { not: 'cancelled' } } },
        distinct: ['orderId'],
        select: { orderId: true },
      }),
      this.prisma.orderItem.aggregate({
        where: { sellerId: seller.id, fulfilment: { not: 'cancelled' }, order: { status: { not: 'cancelled' } } },
        _sum: { lineTotalMinor: true },
      }),
    ]);
    const products = { active: 0, draft: 0, archived: 0 };
    for (const row of counts) products[row.status] = row._count._all;
    return {
      storeName: seller.storeName,
      products,
      unitsInStock: stock._sum.stock ?? 0,
      openOrders: open.length,
      revenue: money(revenue._sum.lineTotalMinor ?? 0),
    };
  }

  async listProducts(userId: string, status?: ProductStatus) {
    const seller = await this.sellerFor(userId);
    const rows = await this.prisma.product.findMany({
      where: { sellerId: seller.id, ...(status ? { status } : {}) },
      include: { images: { orderBy: { position: 'asc' }, take: 1 }, variants: { select: { stock: true } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: MAX_LISTED_PRODUCTS,
    });
    return rows.map(row => ({
      id: row.id,
      title: row.title,
      status: row.status,
      price: money(row.priceMinor, row.currency),
      thumbnailUrl: row.images[0]?.url ?? null,
      variantCount: row.variants.length,
      unitsInStock: row.variants.reduce((sum, v) => sum + v.stock, 0),
    }));
  }

  async getProduct(userId: string, id: string) {
    const seller = await this.sellerFor(userId);
    const row = await this.prisma.product.findFirst({
      where: { id, sellerId: seller.id },
      include: { images: { orderBy: { position: 'asc' } }, variants: true },
    });
    if (!row) throw new ApiError('not_found');
    return {
      id: row.id,
      status: row.status,
      title: row.title,
      description: row.description,
      categoryId: row.categoryId,
      price: money(row.priceMinor, row.currency),
      variants: row.variants.map(v => ({ id: v.id, size: v.size, colour: v.colour, stock: v.stock })),
      images: row.images.map(image => image.url),
    };
  }

  /** Create (no id) or update. One transaction; variants matched by (size, colour); stock compare-and-set. */
  async saveProduct(userId: string, body: unknown, id?: string) {
    const seller = await this.sellerFor(userId);
    const input: ProductWrite = validate(productWriteSchema, body);
    if (!(await this.prisma.category.findUnique({ where: { id: input.categoryId } }))) {
      throw new ApiError('invalid');
    }
    const productId = id ?? newId('prd');
    await this.prisma.$transaction(async tx => {
      const data = {
        categoryId: input.categoryId,
        title: input.title,
        description: input.description,
        priceMinor: input.priceMinor,
        status: input.status,
      };
      if (id) {
        const current = await tx.product.findFirst({ where: { id, sellerId: seller.id }, select: { mrpMinor: true } });
        if (!current) throw new ApiError('not_found');
        // MRP editing comes with the seller MRP field (Phase 12); keep it valid (≥ price) meanwhile.
        await tx.product.update({ where: { id }, data: { ...data, mrpMinor: Math.max(current.mrpMinor, input.priceMinor) } });
      } else {
        await tx.product.create({ data: { id: productId, sellerId: seller.id, currency: 'INR', mrpMinor: input.priceMinor, ...data } });
      }

      const existing = await tx.productVariant.findMany({ where: { productId } });
      const byKey = new Map(existing.map(v => [`${v.size}|${v.colour}`, v.id]));
      const keep = new Set<string>();
      for (const variant of input.variants) {
        const key = `${variant.size}|${variant.colour}`;
        const variantId = byKey.get(key);
        if (variantId) {
          keep.add(variantId);
          const loaded = input.expectedStock?.[key];
          if (loaded === undefined) {
            await tx.productVariant.update({ where: { id: variantId }, data: { stock: variant.stock } });
          } else if (loaded !== variant.stock) {
            const changed = await tx.productVariant.updateMany({
              where: { id: variantId, stock: loaded },
              data: { stock: variant.stock },
            });
            if (changed.count !== 1) throw new ApiError('stock_changed');
          }
        } else {
          const sku = `${productId}-${variant.size}-${variant.colour}`.toUpperCase().replace(/\s+/g, '');
          const created = await tx.productVariant.create({
            data: { id: newId('var'), productId, size: variant.size, colour: variant.colour, sku, stock: variant.stock },
          });
          keep.add(created.id);
        }
      }
      const dropped = existing.filter(v => !keep.has(v.id)).map(v => v.id);
      if (dropped.length) await tx.productVariant.deleteMany({ where: { id: { in: dropped } } });

      await tx.productImage.deleteMany({ where: { productId } });
      if (input.images.length) {
        await tx.productImage.createMany({
          data: input.images.map((url, position) => ({ productId, position, url })),
        });
      }
    });
    return this.getProduct(userId, productId);
  }

  /** Status only; publishing re-checks the stored product (needs a photo). */
  async setStatus(userId: string, id: string, status: ProductStatus) {
    const seller = await this.sellerFor(userId);
    const product = await this.prisma.product.findFirst({
      where: { id, sellerId: seller.id },
      include: { _count: { select: { images: true, variants: true } } },
    });
    if (!product) throw new ApiError('not_found');
    if (status === 'active' && (product._count.images === 0 || product._count.variants === 0)) {
      throw new ApiError('invalid');
    }
    await this.prisma.product.update({ where: { id }, data: { status } });
    return this.getProduct(userId, id);
  }

  async setStock(userId: string, variantId: string, stock: number): Promise<void> {
    const seller = await this.sellerFor(userId);
    const updated = await this.prisma.productVariant.updateMany({
      where: { id: variantId, product: { sellerId: seller.id } },
      data: { stock },
    });
    if (updated.count === 0) throw new ApiError('not_found');
  }

  private async receivedOrders(sellerId: string, orderId?: string) {
    const orders = await this.prisma.order.findMany({
      where: { items: { some: { sellerId } }, ...(orderId ? { id: orderId } : {}) },
      include: { items: { where: { sellerId }, orderBy: { position: 'asc' } } },
      orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    return orders.map(order => ({
      id: order.id,
      placedAt: order.placedAt.toISOString(),
      status: order.status,
      items: order.items.map(item => ({
        variantId: item.variantId,
        title: item.title,
        size: item.size,
        colour: item.colour,
        quantity: item.quantity,
        lineTotal: money(item.lineTotalMinor, order.currency),
        fulfilment: item.fulfilment,
      })),
      total: money(
        order.items.reduce((sum, item) => sum + item.lineTotalMinor, 0),
        order.currency,
      ),
      shipTo: order.shipTo,
    }));
  }

  async listReceivedOrders(userId: string) {
    return this.receivedOrders((await this.sellerFor(userId)).id);
  }

  async getReceivedOrder(userId: string, orderId: string) {
    const [order] = await this.receivedOrders((await this.sellerFor(userId)).id, orderId);
    if (!order) throw new ApiError('not_found');
    return order;
  }

  /** Ships the caller's pending lines; the order is shipped when no line is pending any more. */
  async markShipped(userId: string, orderId: string) {
    const seller = await this.sellerFor(userId);
    await this.prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id: orderId, items: { some: { sellerId: seller.id } } } });
      if (!order) throw new ApiError('not_found');
      if (order.status !== 'placed') throw new ApiError('not_shippable');
      const shipped = await tx.orderItem.updateMany({
        where: { orderId, sellerId: seller.id, fulfilment: 'pending' },
        data: { fulfilment: 'shipped' },
      });
      if (shipped.count === 0) throw new ApiError('not_shippable');
      const pending = await tx.orderItem.count({ where: { orderId, fulfilment: 'pending' } });
      if (pending === 0) await tx.order.update({ where: { id: orderId }, data: { status: 'shipped' } });
    });
    return this.getReceivedOrder(userId, orderId);
  }
}
