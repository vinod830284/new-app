import { Linking } from 'react-native';
import { z } from 'zod';

import { analytics } from '@/core/analytics/analytics';
import { createLogger } from '@/core/monitoring/logger';

import { APP_SCHEME } from './linking';

/**
 * Push-notification tap → in-app route.
 *
 * The push provider (FCM/APNs via @react-native-firebase/messaging or Notifee)
 * is intentionally not bundled in this blueprint because it requires per-project
 * Firebase/APNs credentials. When added, its "notification opened" listener
 * should call `handleNotificationOpened(remoteMessage.data)` — nothing else.
 *
 * Payloads are validated against an allow-list of types and converted to our own
 * deep links, so they go through exactly the same routing + validation path as
 * any other link. Arbitrary URLs from a payload are never opened.
 */
const log = createLogger('notifications');

export const notificationPayloadSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('home') }),
  z.object({ type: z.literal('settings') }),
  z.object({ type: z.literal('product'), productId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) }),
]);

export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;

export function notificationToDeepLink(data: unknown): string | null {
  const parsed = notificationPayloadSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }
  switch (parsed.data.type) {
    case 'home':
      return `${APP_SCHEME}home`;
    case 'settings':
      return `${APP_SCHEME}settings`;
    case 'product':
      return `${APP_SCHEME}products/${encodeURIComponent(parsed.data.productId)}`;
  }
}

export async function handleNotificationOpened(data: unknown): Promise<void> {
  const url = notificationToDeepLink(data);
  if (!url) {
    log.warn('Ignored notification with unsupported payload');
    return;
  }
  analytics.track('notification_opened', {
    route: url.replace(APP_SCHEME, '').split('/')[0] ?? 'unknown',
  });
  await Linking.openURL(url);
}
