import * as Keychain from 'react-native-keychain';
import { z } from 'zod';

/**
 * Credential storage backed by the iOS Keychain / Android Keystore.
 * Items are bound to this device (not included in backups or iCloud sync) and
 * only readable while the device is unlocked.
 */
const SERVICE = 'app.session';

export const storedSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

export type StoredSession = z.infer<typeof storedSessionSchema>;

const OPTIONS = {
  service: SERVICE,
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} as const;

export const secureStorage = {
  async saveSession(session: StoredSession): Promise<void> {
    const result = await Keychain.setGenericPassword('session', JSON.stringify(session), OPTIONS);
    if (result === false) {
      throw new Error('Unable to persist session to secure storage');
    }
  },

  async readSession(): Promise<StoredSession | null> {
    const credentials = await Keychain.getGenericPassword({ service: SERVICE });
    if (!credentials) {
      return null;
    }
    try {
      const parsed = storedSessionSchema.safeParse(JSON.parse(credentials.password));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  },

  async clearSession(): Promise<void> {
    await Keychain.resetGenericPassword({ service: SERVICE });
  },
};
