import type { TabConfig } from '@/core/remoteConfig/remoteConfig.schema';

import { visibleTabs } from './visibleTabs';

const tabs: TabConfig[] = [
  { id: 'shop', labelKey: 'tabs.shop', icon: 'home' },
  { id: 'wishlist', labelKey: 'tabs.wishlist', icon: 'heart', permission: 'wishlist:use' },
  { id: 'sellerDashboard', labelKey: 'tabs.seller', icon: 'grid', permission: 'seller:dashboard' },
  { id: 'shop', labelKey: 'tabs.shop', icon: 'home' },
];

describe('visibleTabs', () => {
  it('drops tabs the user has no permission for and duplicates; always keeps account', () => {
    const ids = visibleTabs(tabs, p => p === 'wishlist:use').map(t => t.id);
    expect(ids).toEqual(['shop', 'wishlist', 'account']);
  });

  it('shows permitted tabs in the configured order', () => {
    const ids = visibleTabs(tabs, () => true).map(t => t.id);
    expect(ids).toEqual(['shop', 'wishlist', 'sellerDashboard', 'account']);
  });

  it('a config without a permission still cannot show seller tabs to buyers (minimum in code)', () => {
    const ids = visibleTabs(
      [
        { id: 'shop', labelKey: 'tabs.shop', icon: 'home' },
        { id: 'sellerProducts', labelKey: 'x', icon: 'list' },
        { id: 'sellerDashboard', labelKey: 'x', icon: 'grid' },
      ],
      p => p === 'wishlist:use' || p === 'cart:use',
    ).map(t => t.id);
    expect(ids).toEqual(['shop', 'account']);
  });

  it('hides tabs that require unknown permissions (fail closed)', () => {
    const ids = visibleTabs(
      [{ id: 'shop', labelKey: 'x', icon: 'home', permission: 'future:thing' }],
      p => p === 'wishlist:use',
    ).map(t => t.id);
    expect(ids).toEqual(['account']);
  });
});
