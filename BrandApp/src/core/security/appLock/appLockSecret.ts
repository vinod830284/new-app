import * as Keychain from 'react-native-keychain';

/**
 * Unlocking means reading a random secret that the iOS Keychain (SecAccessControl, Secure Enclave)
 * or the Android Keystore (user-authentication-bound AES key) releases only after biometric or
 * passcode authentication; faking the system prompt's "success" callback cannot release it.
 *
 * The sealed value IS the session (refresh token) while app lock is on (Phase 4): a faked unlock
 * returns no valid token, so the app cannot resume a session without real authentication.
 * Android also accepts any user authentication from the last 5 seconds (library key validity).
 *
 * - BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE: enrolling a new fingerprint/face invalidates the
 *   biometric path (an attacker can't add their own finger), passcode still works.
 * - WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: the item is deleted if the user removes the device
 *   passcode, and it never leaves the device.
 */

const SERVICE = 'app.lock';

export type BiometryKind = 'face' | 'fingerprint' | 'iris' | 'none';

export type UnlockResult = 'unlocked' | 'cancelled' | 'failed' | 'invalidated';

/** Translated text for the system biometric/passcode prompt. */
export interface AuthPrompt {
  title: string;
  cancel: string;
}

export interface AppLockCapability {
  /** Device has a passcode (required) — biometrics are optional, passcode is the fallback. */
  supported: boolean;
  biometry: BiometryKind;
}

function toBiometryKind(type: Keychain.BIOMETRY_TYPE | null): BiometryKind {
  switch (type) {
    case Keychain.BIOMETRY_TYPE.FACE_ID:
    case Keychain.BIOMETRY_TYPE.FACE:
      return 'face';
    case Keychain.BIOMETRY_TYPE.TOUCH_ID:
    case Keychain.BIOMETRY_TYPE.FINGERPRINT:
      return 'fingerprint';
    case Keychain.BIOMETRY_TYPE.IRIS:
    case Keychain.BIOMETRY_TYPE.OPTIC_ID:
      return 'iris';
    default:
      return 'none';
  }
}

async function store(secret: string): Promise<boolean> {
  const stored = await Keychain.setGenericPassword('app-lock', secret, {
    service: SERVICE,
    accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE,
    accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
    securityLevel: Keychain.SECURITY_LEVEL.SECURE_HARDWARE,
  });
  return stored !== false;
}

function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

export const appLockSecret = {
  async capability(): Promise<AppLockCapability> {
    const [canAuthenticate, biometryType] = await Promise.all([
      Keychain.canImplyAuthentication({
        authenticationType: Keychain.AUTHENTICATION_TYPE.DEVICE_PASSCODE_OR_BIOMETRICS,
      }),
      Keychain.getSupportedBiometryType(),
    ]);
    return { supported: canAuthenticate, biometry: toBiometryKind(biometryType) };
  },

  /**
   * Seals `secret` (the session, see authService) behind biometrics/passcode, then proves the user
   * can unlock it. On any failure the item is removed again.
   */
  async enable(prompt: AuthPrompt, secret: string): Promise<UnlockResult> {
    if (!(await store(secret))) {
      return 'failed';
    }
    const { result } = await appLockSecret.unlock(prompt);
    if (result !== 'unlocked') {
      await appLockSecret.disable();
    }
    return result;
  },

  /** Rewrites the sealed value (token rotation). Call right after a successful unlock. */
  async replaceSecret(secret: string): Promise<boolean> {
    return store(secret);
  },

  /** On success returns the sealed value; the caller must validate it (a faked unlock has none). */
  async unlock(prompt: AuthPrompt): Promise<{ result: UnlockResult; secret?: string }> {
    try {
      const credentials = await Keychain.getGenericPassword({
        service: SERVICE,
        authenticationPrompt: { title: prompt.title, cancel: prompt.cancel },
      });
      // Missing item: the device passcode was removed (item auto-deleted) — trust is gone.
      return credentials
        ? { result: 'unlocked', secret: credentials.password }
        : { result: 'invalidated' };
    } catch (error) {
      switch (errorCode(error)) {
        case Keychain.ERROR_CODE.AUTH_CANCELED:
          return { result: 'cancelled' };
        case Keychain.ERROR_CODE.AUTH_INVALIDATED:
        case Keychain.ERROR_CODE.PASSCODE_NOT_SET:
          return { result: 'invalidated' };
        default:
          return { result: 'failed' };
      }
    }
  },

  /** Whether the protected item exists (no prompt). The source of truth for "lock enabled". */
  async exists(): Promise<boolean> {
    return Keychain.hasGenericPassword({ service: SERVICE });
  },

  async disable(): Promise<void> {
    await Keychain.resetGenericPassword({ service: SERVICE });
  },
};
