import { z } from 'zod';

import type { SqlDatabase } from '@/core/database/types';
import { assertCan, type User } from '@/features/auth';
import { newId } from '@/core/crypto/ids';

import { normaliseAddress, validateAddress } from '../model/addressForm';
import { OrderError } from '../model/errors';
import type { Address, AddressInput } from '../model/types';

/** Delivery addresses, per user (stand-in for the backend's address book). */
export const MAX_ADDRESSES = 10;

const addressRow = z.object({
  id: z.string(),
  full_name: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().nullable(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
  is_default: z.number().int(),
});

function toAddress(row: z.infer<typeof addressRow>): Address {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    line1: row.line1,
    ...(row.line2 ? { line2: row.line2 } : {}),
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    isDefault: row.is_default === 1,
  };
}

export function createAddressRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => Date = () => new Date(),
) {
  return {
    /** Default first, then newest. */
    async list(user: User | null): Promise<Address[]> {
      assertCan(user, 'orders:view');
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT id, full_name, phone, line1, line2, city, state, pincode, is_default
           FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC, id`,
        [user.id],
      );
      return rows.map(row => toAddress(addressRow.parse(row)));
    },

    /** Creates (no id) or updates the caller's own address. The first address becomes the default. */
    async save(user: User | null, raw: AddressInput, id?: string): Promise<Address> {
      assertCan(user, 'orders:view');
      if (Object.keys(validateAddress(raw)).length) throw new OrderError('address_invalid');
      const input = normaliseAddress(raw);
      const db = await getDb();
      const addressId = id ?? newId('adr');
      await db.transaction(async tx => {
        if (id) {
          const updated = await tx.execute(
            `UPDATE addresses SET full_name = ?, phone = ?, line1 = ?, line2 = ?, city = ?, state = ?, pincode = ?
              WHERE id = ? AND user_id = ?`,
            [
              input.fullName,
              input.phone,
              input.line1,
              input.line2 ?? null,
              input.city,
              input.state,
              input.pincode,
              id,
              user.id,
            ],
          );
          if (updated.rowsAffected !== 1) throw new OrderError('address_required');
          return;
        }
        const { rows } = await tx.execute('SELECT count(*) AS n FROM addresses WHERE user_id = ?', [
          user.id,
        ]);
        const count = Number(rows[0]?.n ?? 0);
        if (count >= MAX_ADDRESSES) throw new OrderError('address_limit');
        await tx.execute(
          `INSERT INTO addresses (id, user_id, full_name, phone, line1, line2, city, state, pincode, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            addressId,
            user.id,
            input.fullName,
            input.phone,
            input.line1,
            input.line2 ?? null,
            input.city,
            input.state,
            input.pincode,
            count === 0 ? 1 : 0,
            now().toISOString(),
          ],
        );
      });
      const saved = (await this.list(user)).find(address => address.id === addressId);
      if (!saved) throw new OrderError('address_required');
      return saved;
    },

    async setDefault(user: User | null, id: string): Promise<void> {
      assertCan(user, 'orders:view');
      const db = await getDb();
      await db.transaction(async tx => {
        const owned = await tx.execute('SELECT 1 FROM addresses WHERE id = ? AND user_id = ?', [
          id,
          user.id,
        ]);
        if (!owned.rows.length) throw new OrderError('address_required');
        await tx.execute('UPDATE addresses SET is_default = (id = ?) WHERE user_id = ?', [
          id,
          user.id,
        ]);
      });
    },

    async remove(user: User | null, id: string): Promise<void> {
      assertCan(user, 'orders:view');
      const db = await getDb();
      await db.transaction(async tx => {
        const { rows } = await tx.execute(
          'SELECT is_default FROM addresses WHERE id = ? AND user_id = ?',
          [id, user.id],
        );
        if (!rows[0]) return;
        await tx.execute('DELETE FROM addresses WHERE id = ? AND user_id = ?', [id, user.id]);
        if (rows[0].is_default === 1) {
          // Keep exactly one default while any address exists.
          await tx.execute(
            `UPDATE addresses SET is_default = 1 WHERE id = (
               SELECT id FROM addresses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1)`,
            [user.id],
          );
        }
      });
    },
  };
}

/** The local "server"; clients use the AddressRepository contract. */
export type LocalAddressBackend = ReturnType<typeof createAddressRepository>;
