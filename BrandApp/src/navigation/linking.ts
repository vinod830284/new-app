import type { LinkingOptions } from '@react-navigation/native';

import { appScheme, deepLinkHost } from '@/core/config/brand';
import { createLogger } from '@/core/monitoring/logger';

import type { RootStackParamList } from './types';

/**
 * Deep link contract (scheme and host come from brand.config.json):
 *   <scheme>://shop  (alias: home)     → shop
 *   <scheme>://wishlist                → wishlist
 *   <scheme>://account (alias: settings) → account
 *   <scheme>://seller                  → seller dashboard (only if the user has that tab)
 *   <scheme>://products/<id>           → product detail (id validated in routes.tsx)
 *   https://<env-host>/shop            (universal / app links)
 *
 * Security: only our scheme and our exact HTTPS host are accepted (`filter`);
 * any route params must be parsed defensively and re-validated in
 * navigation/routes.tsx. Deep links never carry tokens or trigger
 * state-changing actions.
 */
const log = createLogger('linking');

export const APP_SCHEME = appScheme;

export function isAllowedDeepLink(url: string, host: string = deepLinkHost): boolean {
  if (url.startsWith(APP_SCHEME)) {
    return true;
  }
  const match = /^https:\/\/([^/?#]+)(?:[/?#]|$)/i.exec(url);
  return match?.[1]?.toLowerCase() === host.toLowerCase();
}

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [APP_SCHEME, `https://${deepLinkHost}`],
  filter: url => {
    const allowed = isAllowedDeepLink(url);
    if (!allowed) {
      log.warn('Rejected deep link from unexpected origin');
    }
    return allowed;
  },
  config: {
    screens: {
      Login: 'login',
      App: {
        screens: {
          shop: { path: 'shop', alias: ['home'] },
          wishlist: 'wishlist',
          bag: 'bag',
          account: { path: 'account', alias: ['settings'] },
          // Only resolves for users whose tab list contains it (permission seller:dashboard).
          sellerDashboard: 'seller',
          sellerProducts: 'seller/products',
          sellerOrders: 'seller/orders',
        },
      },
      ProductDetail: 'products/:productId',
      Orders: 'orders',
      OrderDetail: 'orders/:orderId',
    },
  },
};
