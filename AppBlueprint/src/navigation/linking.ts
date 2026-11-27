import type { LinkingOptions } from '@react-navigation/native';

import { env } from '@/core/config/env';
import { createLogger } from '@/core/monitoring/logger';

import type { RootStackParamList } from './types';

/**
 * Deep link contract:
 *   appblueprint://products            → product list
 *   appblueprint://products/:id        → product detail
 *   appblueprint://settings            → settings
 *   https://<DEEP_LINK_HOST>/products/:id  (universal / app links)
 *
 * Security: only our scheme and our exact HTTPS host are accepted (`filter`);
 * route params are parsed defensively and re-validated by the destination
 * screen (see ProductDetailRoute). Deep links never carry tokens or trigger
 * state-changing actions.
 */
const log = createLogger('linking');

export const APP_SCHEME = 'appblueprint://';

export function isAllowedDeepLink(url: string, host: string = env.DEEP_LINK_HOST): boolean {
  if (url.startsWith(APP_SCHEME)) {
    return true;
  }
  const match = /^https:\/\/([^/?#]+)(?:[/?#]|$)/i.exec(url);
  return match?.[1]?.toLowerCase() === host.toLowerCase();
}

/** Returns a positive integer id, or NaN for anything else (handled by the screen). */
export function parseProductId(raw: string): number {
  return /^\d{1,10}$/.test(raw) ? Number(raw) : Number.NaN;
}

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [APP_SCHEME, `https://${env.DEEP_LINK_HOST}`],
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
      Main: {
        screens: {
          ProductsTab: {
            screens: {
              ProductList: 'products',
              ProductDetail: { path: 'products/:id', parse: { id: parseProductId } },
            },
          },
          Settings: 'settings',
        },
      },
    },
  },
};
