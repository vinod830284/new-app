import { Linking } from 'react-native';

import { appScheme } from '@/core/config/brand';

import { handleNotificationOpened, notificationToDeepLink } from './notificationRouting';

describe('notification routing', () => {
  it('maps allow-listed payloads to internal deep links', () => {
    expect(notificationToDeepLink({ type: 'home' })).toBe(`${appScheme}home`);
    expect(notificationToDeepLink({ type: 'product', productId: 'prd_0001' })).toBe(
      `${appScheme}products/prd_0001`,
    );
    expect(notificationToDeepLink({ type: 'product', productId: '../settings' })).toBeNull();
    expect(notificationToDeepLink({ type: 'product' })).toBeNull();
    expect(notificationToDeepLink({ type: 'settings' })).toBe(`${appScheme}settings`);
  });

  it('ignores unknown or malicious payloads', async () => {
    const openURL = jest.spyOn(Linking, 'openURL');
    expect(notificationToDeepLink({ type: 'url', href: 'https://evil.com' })).toBeNull();
    expect(notificationToDeepLink({})).toBeNull();
    await handleNotificationOpened({ type: 'url', href: 'https://evil.com' });
    expect(openURL).not.toHaveBeenCalled();
  });
});
