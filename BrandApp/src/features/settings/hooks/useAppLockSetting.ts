import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { analytics } from '@/core/analytics/analytics';
import { brand } from '@/core/config/brand';
import { appLockSecret, type BiometryKind } from '@/core/security/appLock/appLockSecret';
import { authService } from '@/features/auth';
import { useAppLockStore } from '@/core/security/appLock/appLockStore';
import { APP_LOCK_POLICY } from '@/core/security/appLock/lockPolicy';

const BIOMETRY_LABEL_KEY = {
  face: 'settings.biometry.face',
  fingerprint: 'settings.biometry.fingerprint',
  iris: 'settings.biometry.iris',
  none: 'settings.biometry.none',
} as const satisfies Record<BiometryKind, string>;

export function useAppLockSetting() {
  const { t } = useTranslation();
  const enabled = useAppLockStore(state => state.enabled);
  const setEnabled = useAppLockStore(state => state.setEnabled);
  const capability = useQuery({
    queryKey: ['security', 'app-lock-capability'],
    queryFn: () => appLockSecret.capability(),
    staleTime: 60_000,
  });

  const toggle = useMutation({
    mutationKey: ['security', 'app-lock-toggle'],
    mutationFn: async (next: boolean): Promise<boolean> => {
      if (!next) {
        // Turning the lock OFF needs the same authentication as unlocking.
        const result = await authService.disableAppLock({
          title: t('security.disablePrompt', { brand: brand.displayName }),
          cancel: t('security.cancel'),
        });
        return result !== 'unlocked';
      }
      // Enabling requires proving the user can unlock right now.
      // Enabling seals the session behind biometrics and proves the user can unlock it.
      const result = await authService.enableAppLock({
        title: t('security.enablePrompt', { brand: brand.displayName }),
        cancel: t('security.cancel'),
      });
      return result === 'unlocked';
    },
    onSuccess: (isEnabled, requested) => {
      if (isEnabled === requested) {
        analytics.track('app_lock_changed', { enabled: isEnabled });
      }
    },
    // Success OR failure: the Keychain item is the truth (a half-finished toggle must not leave
    // the runtime lock off while the session is sealed, or on while nothing is sealed).
    onSettled: async () => {
      setEnabled(await appLockSecret.exists());
    },
  });

  const biometry = capability.data?.biometry ?? 'none';
  return {
    idleMinutes: Math.round(APP_LOCK_POLICY.idleTimeoutMs / 60_000),
    backgroundSeconds: Math.round(APP_LOCK_POLICY.backgroundGraceMs / 1000),
    enabled,
    supported: capability.data?.supported ?? false,
    method: t(BIOMETRY_LABEL_KEY[biometry]),
    isChanging: toggle.isPending,
    setEnabled: (next: boolean) => toggle.mutate(next),
  };
}
