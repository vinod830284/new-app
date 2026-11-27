import type { SellerStatus } from '../generated/prisma/client';

/** Mirrors the app (src/features/auth/model/permissions.ts). The server decides; the app only hides UI. */
export type Permission =
  | 'wishlist:use'
  | 'cart:use'
  | 'orders:view'
  | 'seller:apply'
  | 'seller:dashboard'
  | 'seller:manage-products';

export function permissionsFor(sellerStatus: SellerStatus | null): Permission[] {
  const granted: Permission[] = ['wishlist:use', 'cart:use', 'orders:view'];
  if (sellerStatus === null || sellerStatus === 'rejected') granted.push('seller:apply');
  if (sellerStatus === 'approved') granted.push('seller:dashboard', 'seller:manage-products');
  return granted;
}
