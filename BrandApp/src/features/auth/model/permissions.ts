import { AuthError } from './errors';
import type { Role, SellerProfile, User } from './types';

/**
 * Permissions come from the SERVER with the user (`user.permissions`). The app uses them for UI
 * (which tabs exist, which buttons show) and every repository re-checks them with `assertCan`:
 * hiding a button is never the security boundary.
 */
export const PERMISSIONS = [
  'wishlist:use',
  'cart:use',
  'orders:view',
  'seller:apply',
  'seller:dashboard',
  'seller:manage-products',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/**
 * The server-side rule, implemented here for the LOCAL backend (localAuthRepository). The NestJS
 * backend computes the same list; the app never calls this for its own decisions.
 */
export function permissionsFor(seller: SellerProfile | null): Permission[] {
  const granted: Permission[] = ['wishlist:use', 'cart:use', 'orders:view'];
  if (seller === null || seller.status === 'rejected') granted.push('seller:apply');
  if (seller?.status === 'approved') granted.push('seller:dashboard', 'seller:manage-products');
  return granted;
}

/** Unknown permission names (e.g. from a newer backend) are simply not granted. */
export function can(user: User | null, permission: string): boolean {
  return user?.permissions.includes(permission) ?? false;
}

export function assertCan(user: User | null, permission: Permission): asserts user is User {
  if (!can(user, permission)) {
    throw new AuthError('not_allowed', `Missing permission ${permission}`);
  }
}

/** The role actually shown: a stored 'seller' preference is ignored unless the user may sell. */
export function effectiveRole(user: User | null, requested: Role): Role {
  return requested === 'seller' && can(user, 'seller:dashboard') ? 'seller' : 'buyer';
}
