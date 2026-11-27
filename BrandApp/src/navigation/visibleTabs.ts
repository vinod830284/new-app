import type { TabConfig, TabId } from '@/core/remoteConfig/remoteConfig.schema';

/**
 * Which tabs a user gets: the configured list, minus tabs whose permission the user lacks (permissions
 * come from the user API), without duplicates. The account tab is always kept, so signing out can
 * never be configured away. Unknown permissions hide the tab (fail closed).
 */
/**
 * The minimum permission each screen needs, in CODE: a config can add a stricter permission but can
 * never drop this one (e.g. show seller tabs to buyers).
 */
const REQUIRED_PERMISSION: Partial<Record<TabId, string>> = {
  wishlist: 'wishlist:use',
  bag: 'cart:use',
  sellerDashboard: 'seller:dashboard',
  sellerProducts: 'seller:manage-products',
  sellerOrders: 'seller:manage-products',
};

export function visibleTabs(
  configured: readonly TabConfig[],
  hasPermission: (permission: string) => boolean,
): TabConfig[] {
  const seen = new Set<TabId>();
  const tabs = configured.filter(tab => {
    if (seen.has(tab.id)) return false;
    seen.add(tab.id);
    const required = REQUIRED_PERMISSION[tab.id];
    return (
      (required === undefined || hasPermission(required)) &&
      (tab.permission === undefined || hasPermission(tab.permission))
    );
  });
  if (!tabs.some(tab => tab.id === 'account')) {
    tabs.push({ id: 'account', labelKey: 'tabs.account', icon: 'user' });
  }
  return tabs;
}
