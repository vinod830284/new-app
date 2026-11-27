import { useEffect } from 'react';
import { NativeModules, Platform } from 'react-native';

import { runSafely } from '@/core/errors/globalErrorHandlers';

import { setScreenCaptureBlocked } from './integrity';

/**
 * Screens that show credentials, personal or payment data call `useScreenCaptureProtection()`.
 * Protection is reference-counted: it stays on while ANY protected screen is mounted (e.g. a
 * protected screen under a pushed screen).
 *
 * - **Android:** FLAG_SECURE (via freeRASP): screenshots and recordings are blank.
 * - **iOS:** there is no API to block screenshots. While a protected screen is shown AND the screen is
 *   being recorded, mirrored or AirPlayed, the native `BrandPrivacyCover` module
 *   (`ios/LocalPods/BrandPrivacyCover`) covers the window. (freeRASP's iOS blocking re-parents the
 *   window into a secure text field and corrupted the view tree on iOS 26, crashing VoiceOver users:
 *   found with Maestro in Phase 5b, so it is not used.) Secure text entry is excluded from
 *   captures by iOS itself; the app-switcher cover lives in SceneDelegate.
 */
interface PrivacyCoverModule {
  setSensitive(sensitive: boolean): void;
}

function setProtected(on: boolean): void {
  if (Platform.OS === 'android') {
    runSafely(setScreenCaptureBlocked(on), on ? 'block-screen-capture' : 'unblock-screen-capture');
    return;
  }
  const cover = (NativeModules as { BrandPrivacyCover?: PrivacyCoverModule }).BrandPrivacyCover;
  try {
    cover?.setSensitive(on);
  } catch {
    // Never break a screen because the cover isn't available (e.g. an old build).
  }
}

/** For developer diagnostics: is the native protection for this platform present? */
export function screenProtectionAvailable(): boolean {
  return (
    Platform.OS === 'android' ||
    Boolean((NativeModules as Record<string, unknown>).BrandPrivacyCover)
  );
}

let protectedScreens = 0;

export function acquireScreenProtection(): () => void {
  protectedScreens += 1;
  if (protectedScreens === 1) setProtected(true);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    protectedScreens -= 1;
    if (protectedScreens === 0) setProtected(false);
  };
}

export function useScreenCaptureProtection(): void {
  useEffect(() => acquireScreenProtection(), []);
}

/** Test seam. */
export function protectedScreenCount(): number {
  return protectedScreens;
}
