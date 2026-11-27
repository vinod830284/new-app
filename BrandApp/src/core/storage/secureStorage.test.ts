import * as Keychain from 'react-native-keychain';

import { secureStorage } from './secureStorage';

describe('database key', () => {
  beforeEach(() => secureStorage.clearDatabaseKey());

  it('generates a random 256-bit key once and reuses it', async () => {
    const first = await secureStorage.getOrCreateDatabaseKey();
    const second = await secureStorage.getOrCreateDatabaseKey();
    expect(first.created).toBe(true);
    expect(first.key).toMatch(/^[0-9a-f]{64}$/);
    expect(second).toEqual({ key: first.key, created: false });
  });

  it('stores it device-bound and only while unlocked', async () => {
    await secureStorage.getOrCreateDatabaseKey();
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      'database',
      expect.any(String),
      expect.objectContaining({
        service: 'app.database-key',
        accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
    );
  });

  it('never reuses a malformed stored key', async () => {
    await Keychain.setGenericPassword('database', 'not-a-key', { service: 'app.database-key' });
    const result = await secureStorage.getOrCreateDatabaseKey();
    expect(result.created).toBe(true);
    expect(result.key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('produces different keys after a wipe', async () => {
    const first = await secureStorage.getOrCreateDatabaseKey();
    await secureStorage.clearDatabaseKey();
    const second = await secureStorage.getOrCreateDatabaseKey();
    expect(second.key).not.toBe(first.key);
  });
});
