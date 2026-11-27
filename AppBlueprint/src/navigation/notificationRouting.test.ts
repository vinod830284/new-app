import { Linking } from 'react-native';

import { handleNotificationOpened, notificationToDeepLink } from './notificationRouting';

describe('notification routing', () => {
  it('maps allow-listed payloads to internal deep links', () => {
    expect(notificationToDeepLink({ type: 'product', productId: '12' })).toBe(
      'appblueprint://products/12',
    );
    expect(notificationToDeepLink({ type: 'settings' })).toBe('appblueprint://settings');
  });

  it('ignores unknown or malicious payloads', async () => {
    const openURL = jest.spyOn(Linking, 'openURL');
    expect(notificationToDeepLink({ type: 'url', href: 'https://evil.com' })).toBeNull();
    expect(notificationToDeepLink({ type: 'product', productId: '-1' })).toBeNull();
    await handleNotificationOpened({ type: 'url', href: 'https://evil.com' });
    expect(openURL).not.toHaveBeenCalled();
  });
});
