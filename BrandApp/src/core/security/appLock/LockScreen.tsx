import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { brand } from '@/core/config/brand';
import { runSafely } from '@/core/errors/globalErrorHandlers';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { appLockSecret } from './appLockSecret';
import { useAppLockStore } from './appLockStore';

interface Props {
  /** Always available; the only way out when unlocking is impossible (device security changed). */
  onSignOut: () => void;
  /**
   * Validates the unsealed secret (the session). Returns false when it is not a valid session,
   * e.g. a faked unlock on a hooked device, so the app stays locked.
   */
  onUnlocked: (secret: string) => Promise<boolean>;
}

/** Translation keys (not text), so a language change re-renders the message correctly. */
const MESSAGE_KEYS = {
  failed: 'security.unlockFailed',
  invalidated: 'security.lockInvalidated',
} as const;

/** Full-screen, opaque overlay. Auto-prompts once when shown. */
export function LockScreen({ onSignOut, onUnlocked }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const unlock = useAppLockStore(state => state.unlock);
  const [message, setMessage] = useState<(typeof MESSAGE_KEYS)[keyof typeof MESSAGE_KEYS] | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  /** false once the secret is gone: only signing out can leave this screen. */
  const [canUnlock, setCanUnlock] = useState(true);
  const prompted = useRef(false);

  const attemptUnlock = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    const { result: unlockResult, secret } = await appLockSecret.unlock({
      title: t('security.unlockPrompt', { brand: brand.displayName }),
      cancel: t('security.cancel'),
    });
    // The OS released a value — it must also be a valid session, or trust is gone.
    const result =
      unlockResult === 'unlocked' && !(secret !== undefined && (await onUnlocked(secret)))
        ? 'invalidated'
        : unlockResult;
    setBusy(false);
    if (result === 'unlocked') {
      unlock();
      return;
    }
    analytics.track('app_unlock_failed', { reason: result });
    if (result === 'invalidated') {
      // Stay locked and explain; signing out (which also disables the lock) is the only way on.
      setMessage(MESSAGE_KEYS.invalidated);
      setCanUnlock(false);
    } else if (result === 'failed') {
      setMessage(MESSAGE_KEYS.failed);
    }
  }, [unlock, onUnlocked, t]);

  useEffect(() => {
    if (!prompted.current) {
      prompted.current = true;
      runSafely(attemptUnlock(), 'app-unlock');
    }
  }, [attemptUnlock]);

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.container, { backgroundColor: colors.background }]}
      accessibilityViewIsModal
      testID="lock-screen"
    >
      <AppText variant="title" accessibilityRole="header">
        {t('security.lockedTitle', { brand: brand.displayName })}
      </AppText>
      <AppText tone="muted" style={styles.center}>
        {t('security.lockedMessage')}
      </AppText>
      {message ? (
        <AppText
          tone="danger"
          accessibilityRole="alert"
          style={styles.center}
          testID="lock-message"
        >
          {t(message)}
        </AppText>
      ) : null}
      {canUnlock ? (
        <Button
          title={t('security.unlock')}
          loading={busy}
          onPress={() => runSafely(attemptUnlock(), 'app-unlock')}
          testID="unlock-button"
        />
      ) : null}
      <Button
        title={t('common.signOut')}
        variant="secondary"
        onPress={onSignOut}
        testID="lock-sign-out"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  center: { textAlign: 'center' },
});
