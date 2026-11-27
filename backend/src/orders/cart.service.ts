import { Injectable } from '@nestjs/common';

import { VISIBLE } from '../catalog/catalog.service';
import { ApiError } from '../common/api-error';
import { computeTotals, CURRENCY, MAX_CART_LINES, MAX_QUANTITY, money } from '../common/money';
import { PrismaService, type Tx } from '../prisma.service';

export interface CartLineRow {
  variantId: string;
  productId: string;
  title: string;
  sellerId: string;
  sellerName: string;
  size: string;
  colour: string;
  thumbnailUrl: string | null;
  unitPriceMinor: number;
  currency: string;
  quantity: number;
  stock: number;
}

/** Cart lines with CURRENT prices and stock; lines of hidden products are left out. */
export async function readCartLines(db: Tx | PrismaService, userId: string): Promise<CartLineRow[]> {
  const items = await db.cartItem.findMany({ where: { userId }, orderBy: [{ addedAt: 'desc' }, { variantId: 'asc' }] });
  if (items.length === 0) return [];
  const variants = await db.productVariant.findMany({
    where: { id: { in: items.map(item => item.variantId) }, product: VISIBLE },
    include: {
      product: {
        include: { seller: { select: { displayName: true } }, images: { orderBy: { position: 'asc' }, take: 1 } },
      },
    },
  });
  const byId = new Map(variants.map(variant => [variant.id, variant]));
  return items.flatMap(item => {
    const variant = byId.get(item.variantId);
    if (!variant) return [];
    return [
      {
        variantId: variant.id,
        productId: variant.productId,
        title: variant.product.title,
        sellerId: variant.product.sellerId,
        sellerName: variant.product.seller.displayName,
        size: variant.size,
        colour: variant.colour,
        thumbnailUrl: variant.product.images[0]?.url ?? null,
        unitPriceMinor: variant.priceMinor ?? variant.product.priceMinor,
        currency: variant.product.currency,
        quantity: item.quantity,
        stock: variant.stock,
      },
    ];
  });
}

export function toCart(lines: CartLineRow[]) {
  return {
    lines: lines.map(line => ({
      variantId: line.variantId,
      productId: line.productId,
      title: line.title,
      sellerId: line.sellerId,
      sellerName: line.sellerName,
      size: line.size,
      colour: line.colour,
      thumbnailUrl: line.thumbnailUrl,
      unitPrice: money(line.unitPriceMinor, line.currency),
      quantity: line.quantity,
      stock: line.stock,
    })),
    // The app warns about short stock; totals use the requested quantities (capped at 10 by the rules).
    totals: computeTotals(lines.map(line => ({ unitPriceMinor: line.unitPriceMinor, quantity: line.quantity }))),
    currency: lines[0]?.currency ?? CURRENCY,
  };
}

async function availableStock(db: Tx | PrismaService, variantId: string): Promise<number> {
  const variant = await db.productVariant.findFirst({ where: { id: variantId, product: VISIBLE } });
  if (!variant) throw new ApiError('product_unavailable');
  return variant.stock;
}

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: string) {
    return toCart(await readCartLines(this.prisma, userId));
  }

  async addItem(userId: string, variantId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1) throw new ApiError('quantity_invalid');
    await this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cart:' + userId}))`;
      const stock = await availableStock(tx, variantId);
      const existing = await tx.cartItem.findUnique({ where: { userId_variantId: { userId, variantId } } });
      if (!existing && (await tx.cartItem.count({ where: { userId } })) >= MAX_CART_LINES) {
        throw new ApiError('cart_full');
      }
      const next = (existing?.quantity ?? 0) + quantity;
      if (next > MAX_QUANTITY) throw new ApiError('quantity_invalid');
      if (next > stock) throw new ApiError('out_of_stock', { variantIds: [variantId] });
      await tx.cartItem.upsert({
        where: { userId_variantId: { userId, variantId } },
        create: { userId, variantId, quantity: next },
        update: { quantity: next },
      });
    });
    return this.getCart(userId);
  }

  /** Absolute quantity; 0 removes the line. */
  async setQuantity(userId: string, variantId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
      throw new ApiError('quantity_invalid');
    }
    if (quantity === 0) {
      await this.prisma.cartItem.deleteMany({ where: { userId, variantId } });
    } else {
      if (quantity > (await availableStock(this.prisma, variantId))) {
        throw new ApiError('out_of_stock', { variantIds: [variantId] });
      }
      const updated = await this.prisma.cartItem.updateMany({ where: { userId, variantId }, data: { quantity } });
      if (updated.count === 0) throw new ApiError('not_found');
    }
    return this.getCart(userId);
  }
}
