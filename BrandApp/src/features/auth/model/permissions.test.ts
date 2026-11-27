import { assertCan, can, effectiveRole, permissionsFor } from './permissions';
import type { SellerProfile, User } from './types';

const userWith = (seller: SellerProfile | null): User => ({
  id: 'u',
  phone: '+919000000009',
  displayName: 'U',
  seller,
  permissions: permissionsFor(seller),
});
const seller = (status: SellerProfile['status']): SellerProfile => ({
  id: 's',
  storeName: 'S',
  status,
});

describe('permissionsFor (the server rule, used by the local backend)', () => {
  it.each([
    [
      'buyer',
      null,
      { 'seller:apply': true, 'seller:dashboard': false, 'seller:manage-products': false },
    ],
    ['pending seller', seller('pending'), { 'seller:apply': false, 'seller:dashboard': false }],
    ['rejected seller', seller('rejected'), { 'seller:apply': true, 'seller:dashboard': false }],
    ['suspended seller', seller('suspended'), { 'seller:apply': false, 'seller:dashboard': false }],
    [
      'approved seller',
      seller('approved'),
      { 'seller:apply': false, 'seller:dashboard': true, 'seller:manage-products': true },
    ],
  ] as const)('%s', (_label, profile, expected) => {
    const user = userWith(profile);
    expect(can(user, 'wishlist:use')).toBe(true);
    for (const [permission, allowed] of Object.entries(expected)) {
      expect(can(user, permission)).toBe(allowed);
    }
  });
});

describe('can / assertCan', () => {
  it('reads ONLY the permissions sent with the user (not the seller status)', () => {
    const tampered: User = { ...userWith(seller('approved')), permissions: ['wishlist:use'] };
    expect(can(tampered, 'seller:dashboard')).toBe(false);
  });

  it('denies everything when signed out, and unknown permissions', () => {
    expect(can(null, 'wishlist:use')).toBe(false);
    expect(can(userWith(null), 'admin:everything')).toBe(false);
    expect(() => assertCan(null, 'wishlist:use')).toThrow(
      expect.objectContaining({ code: 'not_allowed' }),
    );
  });

  it('only users with seller:dashboard can actually be in seller mode', () => {
    expect(effectiveRole(userWith(null), 'seller')).toBe('buyer');
    expect(effectiveRole(userWith(seller('pending')), 'seller')).toBe('buyer');
    expect(effectiveRole(userWith(seller('approved')), 'seller')).toBe('seller');
  });
});
