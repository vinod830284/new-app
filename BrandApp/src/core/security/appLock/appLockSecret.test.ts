import * as Keychain from 'react-native-keychain';

import { appLockSecret } from './appLockSecret';

const rejectWith = (code: string) =>
  jest
    .mocked(Keychain.getGenericPassword)
    .mockRejectedValueOnce(Object.assign(new Error(code), { code }));

describe('appLockSecret', () => {
  beforeEach(() => appLockSecret.disable());

  it('seals the given session behind biometrics/passcode on this device only, then verifies unlock', async () => {
    await expect(
      appLockSecret.enable({ title: 'Turn on', cancel: 'Cancel' }, 'sealed-session'),
    ).resolves.toBe('unlocked');
    expect(Keychain.setGenericPassword).toHaveBeenLastCalledWith(
      'app-lock',
      'sealed-session',
      expect.objectContaining({
        service: 'app.lock',
        accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE,
        accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
      }),
    );
  });

  it('removes the secret again if the user cannot authenticate while enabling', async () => {
    rejectWith('E_AUTH_CANCELED');
    await expect(
      appLockSecret.enable({ title: 'Turn on', cancel: 'Cancel' }, 'sealed-session'),
    ).resolves.toBe('cancelled');
    await expect(appLockSecret.unlock({ title: 'x', cancel: 'Cancel' })).resolves.toEqual({
      result: 'invalidated',
    }); // nothing stored
  });

  it.each([
    ['E_AUTH_CANCELED', 'cancelled'],
    ['E_AUTH_INVALIDATED', 'invalidated'],
    ['E_PASSCODE_NOT_SET', 'invalidated'],
    ['E_BIOMETRIC_LOCKOUT', 'failed'],
  ])('maps %s to %s', async (code, expected) => {
    await appLockSecret.enable({ title: 'Turn on', cancel: 'Cancel' }, 'sealed-session');
    rejectWith(code);
    await expect(appLockSecret.unlock({ title: 'Unlock', cancel: 'Cancel' })).resolves.toEqual({
      result: expected,
    });
  });

  it('treats a missing secret (device passcode removed) as invalidated', async () => {
    await expect(appLockSecret.unlock({ title: 'Unlock', cancel: 'Cancel' })).resolves.toEqual({
      result: 'invalidated',
    });
  });

  it('returns the sealed value on unlock and lets it be replaced (token rotation)', async () => {
    await appLockSecret.enable({ title: 'Turn on', cancel: 'Cancel' }, 'session-v1');
    await appLockSecret.replaceSecret('session-v2');
    await expect(appLockSecret.unlock({ title: 'Unlock', cancel: 'Cancel' })).resolves.toEqual({
      result: 'unlocked',
      secret: 'session-v2',
    });
  });

  it('reports capability from the device', async () => {
    await expect(appLockSecret.capability()).resolves.toEqual({
      supported: true,
      biometry: 'face',
    });
  });
});
