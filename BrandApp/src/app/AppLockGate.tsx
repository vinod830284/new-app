import React, { useCallback, useEffect, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';

import { runSafely } from '@/core/errors/globalErrorHandlers';
import { LockScreen } from '@/core/security/appLock/LockScreen';
import { useAppLockStore } from '@/core/security/appLock/appLockStore';
import { useAppLockLifecycle } from '@/core/security/appLock/useAppLockLifecycle';
import { acquireScreenProtection } from '@/core/security/screenProtection';
import { useTheme } from '@/shared/theme/useTheme';
import { authService, useSessionStatus } from '@/features/auth';

/**
 * Overlays the lock screen on top of the (still mounted) app, so navigation state survives
 * locking. While locked, the underlying tree is hidden from accessibility services too.
 * Every touch counts as activity for the inactivity timer.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const status = useSessionStatus();
  // 'locked' = cold start with the session sealed behind app lock (nothing to show until unlock).
  const hasSession = status === 'authenticated' || status === 'locked';
  const authenticated = status === 'authenticated';
  const enabled = useAppLockStore(state => state.enabled);
  const locked = useAppLockStore(state => state.locked);
  const obscured = useAppLockStore(state => state.obscured);
  const { colors } = useTheme();
  const recordInteraction = useAppLockStore(state => state.recordInteraction);
  useAppLockLifecycle(authenticated && enabled);
  const completeUnlock = useCallback((secret: string) => authService.completeUnlock(secret), []);

  const signOut = useCallback(() => {
    runSafely(authService.signOut('user'), 'sign-out-from-lock');
  }, []);

  const showLock = hasSession && enabled && locked;
  const showCover = authenticated && enabled && obscured && !locked;

  useEffect(() => {
    if (showLock) {
      Keyboard.dismiss(); // a focused input must not keep receiving typing under the lock
    }
  }, [showLock]);

  // Android < 13 has no setRecentsScreenshotEnabled(false): keep FLAG_SECURE on for the whole
  // session while app lock is on, so the recents thumbnail never shows content.
  const needsSessionWideSecure =
    Platform.OS === 'android' && Number(Platform.Version) < 33 && authenticated && enabled;
  useEffect(
    () => (needsSessionWideSecure ? acquireScreenProtection() : undefined),
    [needsSessionWideSecure],
  );
  return (
    <View style={styles.flex} onTouchStart={() => recordInteraction()}>
      <View
        style={styles.flex}
        importantForAccessibility={showLock ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={showLock}
      >
        {children}
      </View>
      {showLock ? <LockScreen onSignOut={signOut} onUnlocked={completeUnlock} /> : null}
      {showCover ? (
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
          testID="privacy-cover"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
