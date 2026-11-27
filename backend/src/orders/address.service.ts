import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { ApiError } from '../common/api-error';
import { newId } from '../common/ids';
import { validate } from '../common/validate';
import { PrismaService } from '../prisma.service';

export const MAX_ADDRESSES = 10;
const clean = (value: string) => value.trim().replace(/\s+/g, ' ');

/** Same rules as the app (src/features/orders/model/addressForm.ts). */
export const addressInputSchema = z.object({
  fullName: z.string().transform(clean).pipe(z.string().min(1).max(60)),
  phone: z.string().trim().regex(/^\+91[6-9]\d{9}$/),
  line1: z.string().transform(clean).pipe(z.string().min(1).max(120)),
  line2: z
    .string()
    .optional()
    .transform(value => (value ? clean(value) : undefined))
    .pipe(z.string().max(120).optional()),
  city: z.string().transform(clean).pipe(z.string().min(1).max(60)),
  state: z.string().transform(clean).pipe(z.string().min(1).max(60)),
  pincode: z.string().transform(value => value.replace(/\s/g, '')).pipe(z.string().regex(/^[1-9]\d{5}$/)),
});

type AddressRow = {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
};

const toAddress = (row: AddressRow) => ({
  id: row.id,
  fullName: row.fullName,
  phone: row.phone,
  line1: row.line1,
  ...(row.line2 ? { line2: row.line2 } : {}),
  city: row.city,
  state: row.state,
  pincode: row.pincode,
  isDefault: row.isDefault,
});

@Injectable()
export class AddressService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const rows = await this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toAddress);
  }

  async save(userId: string, body: unknown, id?: string) {
    const input = validate(addressInputSchema, body, 'address_invalid');
    const data = { ...input, line2: input.line2 ?? null };
    const row = await this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'addr:' + userId}))`;
      if (id) {
        const updated = await tx.address.updateMany({ where: { id, userId }, data });
        if (updated.count === 0) throw new ApiError('not_found');
        return tx.address.findUniqueOrThrow({ where: { id } });
      }
      const count = await tx.address.count({ where: { userId } });
      if (count >= MAX_ADDRESSES) throw new ApiError('address_limit');
      return tx.address.create({ data: { id: newId('adr'), userId, ...data, isDefault: count === 0 } });
    });
    return toAddress(row);
  }

  async setDefault(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async tx => {
      const target = await tx.address.findFirst({ where: { id, userId } });
      if (!target) throw new ApiError('not_found');
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      await tx.address.update({ where: { id }, data: { isDefault: true } });
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async tx => {
      const target = await tx.address.findFirst({ where: { id, userId } });
      if (!target) throw new ApiError('not_found');
      await tx.address.delete({ where: { id } });
      if (target.isDefault) {
        const next = await tx.address.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
  }
}
