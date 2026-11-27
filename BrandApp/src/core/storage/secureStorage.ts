// Polyfills crypto.getRandomValues with the platform CSPRNG (SecRandomCopyBytes / SecureRandom).
import 'react-native-get-random-values';
import * as Keychain from 'react-native-keychain';
import { z } from 'zod';

/** Provided by react-native-get-random-values (no DOM lib in the RN TypeScript config). */
declare const crypto: { getRandomValues<T extends ArrayBufferView>(array: T): T };

/**
 * Credential storage backed by the iOS Keychain / Android Keystore.
 * Items are bound to this device (not included in backups or iCloud sync) and
 * only readable while the device is unlocked.
 */
const SERVICE = 'app.session';
const DATABASE_KEY_SERVICE = 'app.database-key';
const DATABASE_KEY_BYTES = 32; // 256-bit SQLCipher key

export const storedSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

export type StoredSession = z.infer<typeof storedSessionSchema>;

const OPTIONS = {
  service: SERVICE,
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} as const;

const DATABASE_KEY_OPTIONS = {
  service: DATABASE_KEY_SERVICE,
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} as const;

const hexKeySchema = z.string().regex(new RegExp(`^[0-9a-f]{${DATABASE_KEY_BYTES * 2}}$`));

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, byte => byte.toString(16).padStart(2, '0')).join('');
}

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

  /**
   * Returns the database encryption key, generating and storing a new random one on
   * first use. The key never leaves Keychain/Keystore except to open the database.
   */
  async getOrCreateDatabaseKey(): Promise<{ key: string; created: boolean }> {
    const existing = await Keychain.getGenericPassword({ service: DATABASE_KEY_SERVICE });
    if (existing) {
      const parsed = hexKeySchema.safeParse(existing.password);
      if (parsed.success) {
        return { key: parsed.data, created: false };
      }
    }
    const key = randomHex(DATABASE_KEY_BYTES);
    const result = await Keychain.setGenericPassword('database', key, DATABASE_KEY_OPTIONS);
    if (result === false) {
      throw new Error('Unable to persist database key to secure storage');
    }
    return { key, created: true };
  },

  async clearDatabaseKey(): Promise<void> {
    await Keychain.resetGenericPassword({ service: DATABASE_KEY_SERVICE });
  },
};
