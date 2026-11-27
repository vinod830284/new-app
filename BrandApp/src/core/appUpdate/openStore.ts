import { Linking } from 'react-native';

import { createLogger } from '@/core/monitoring/logger';

const log = createLogger('app-update');

export async function openStore(storeUrl: string): Promise<void> {
  try {
    await Linking.openURL(storeUrl);
  } catch (error) {
    log.error('Unable to open store URL', error, { storeUrl });
  }
}
