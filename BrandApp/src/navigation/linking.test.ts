import { appScheme, brand } from '@/core/config/brand';

import { getStateFromPath } from '@react-navigation/native';

import { isAllowedDeepLink, linking } from './linking';

const host = `qa.${brand.webHost}`;

describe('isAllowedDeepLink', () => {
  it.each([
    [`${appScheme}home`, true],
    [`https://${host}/home`, true],
    [`https://${host.toUpperCase()}`, true],
    [`https://${host}.evil.com/home`, false],
    [`https://evil.com/?redirect=https://${host}`, false],
    [`http://${host}/home`, false], // https only
    // eslint-disable-next-line no-script-url -- asserting that script URLs are rejected
    ['javascript:alert(1)', false],
  ])('%s → %s', (url, expected) => {
    expect(isAllowedDeepLink(url, host)).toBe(expected);
  });
});

describe('link → route', () => {
  const route = (path: string) => {
    const state = getStateFromPath(path, linking.config);
    const top = state?.routes[state.routes.length - 1];
    const nested = top?.state?.routes[0];
    return { name: top?.name, params: top?.params, child: nested?.name };
  };

  it('maps product links to ProductDetail with the raw id (validated later by the route)', () => {
    expect(route('products/prd_0001')).toMatchObject({
      name: 'ProductDetail',
      params: { productId: 'prd_0001' },
    });
  });

  it('keeps old "home" links working as the Shop tab', () => {
    expect(route('home')).toMatchObject({ name: 'App', child: 'shop' });
    expect(route('shop')).toMatchObject({ name: 'App', child: 'shop' });
    expect(route('wishlist')).toMatchObject({ name: 'App', child: 'wishlist' });
    expect(route('settings')).toMatchObject({ name: 'App', child: 'account' });
  });

  it('maps seller links to the seller tab (which only exists for users with seller:dashboard)', () => {
    expect(route('seller')).toMatchObject({ name: 'App', child: 'sellerDashboard' });
  });
});
