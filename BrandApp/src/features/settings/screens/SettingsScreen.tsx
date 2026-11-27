import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { appInfo } from '@/core/config/appInfo';
import { brand } from '@/core/config/brand';
import { can, formatPhone, useCurrentUser, useLogout } from '@/features/auth';
import { SellerAccountCard } from '@/features/seller';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { Button } from '@/shared/ui/Button';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { ThemedSwitch } from '@/shared/ui/ThemedSwitch';
import { spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { RegionalSettings } from '../components/RegionalSettings';
import { SettingsSection } from '../components/SettingsSection';
import { useAppLockSetting } from '../hooks/useAppLockSetting';
import { screenProtectionAvailable } from '@/core/security/screenProtection';

import { getLocalDataDiagnostics } from '../model/diagnostics';
import { usePrivacyStore } from '../model/privacyStore';

interface Props {
  /** Opens order history (composed in by navigation; hidden when absent or not permitted). */
  onOpenOrders?: () => void;
}

export function SettingsScreen({ onOpenOrders }: Props = {}) {
  const { t } = useTranslation();
  const barInset = useFloatingBarInset();
  const user = useCurrentUser();
  const { colors } = useTheme();
  const logout = useLogout();
  const analyticsEnabled = usePrivacyStore(state => state.analyticsEnabled);
  const setAnalyticsEnabled = usePrivacyStore(state => state.setAnalyticsEnabled);
  const appLock = useAppLockSetting();
  const diagnostics = useQuery({
    queryKey: ['settings', 'diagnostics'],
    queryFn: getLocalDataDiagnostics,
    enabled: __DEV__,
  });

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader variant="large" title={t('settings.title')} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: barInset + spacing.xxl }]}
      >
        <SettingsSection>
          <AppText variant="caption" tone="muted">
            {t('settings.signedInAs')}
          </AppText>
          <AppText variant="subtitle">{user?.displayName ?? t('common.unknown')}</AppText>
          {user?.phone ? (
            <AppText tone="muted" testID="account-phone">
              {formatPhone(user.phone)}
            </AppText>
          ) : null}
        </SettingsSection>

        {onOpenOrders && can(user, 'orders:view') ? (
          <SettingsSection>
            <Pressable
              onPress={onOpenOrders}
              accessibilityRole="button"
              style={styles.row}
              testID="account-orders"
            >
              <AppText style={styles.flex}>{t('orders.myOrders')}</AppText>
              <Icon name="chevronRight" color={colors.textMuted} size={16} />
            </Pressable>
          </SettingsSection>
        ) : null}

        <SettingsSection title={t('settings.selling')}>
          <SellerAccountCard />
        </SettingsSection>

        <SettingsSection>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText>{t('settings.analytics')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('settings.analyticsHint')}
              </AppText>
            </View>
            <ThemedSwitch
              value={analyticsEnabled}
              onValueChange={setAnalyticsEnabled}
              accessibilityLabel={t('settings.analytics')}
              testID="analytics-toggle"
            />
          </View>
        </SettingsSection>

        <SettingsSection>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText>{t('settings.appLock')}</AppText>
              <AppText variant="caption" tone="muted" testID="app-lock-caption">
                {appLock.supported
                  ? t('settings.appLockHint', {
                      method: appLock.method,
                      minutes: appLock.idleMinutes,
                      seconds: appLock.backgroundSeconds,
                    })
                  : t('settings.appLockUnsupported')}
              </AppText>
            </View>
            <ThemedSwitch
              value={appLock.enabled}
              onValueChange={appLock.setEnabled}
              disabled={!appLock.supported || appLock.isChanging}
              accessibilityLabel={t('settings.appLock')}
              testID="app-lock-toggle"
            />
          </View>
        </SettingsSection>

        <RegionalSettings />

        <SettingsSection testID="app-info">
          <AppText variant="caption" tone="muted">
            {t('settings.about', {
              brand: brand.displayName,
              version: appInfo.version,
              build: appInfo.buildNumber,
              environment: appInfo.environment,
            })}
          </AppText>
          {__DEV__ && diagnostics.data ? (
            <AppText variant="caption" tone="muted" testID="db-diagnostics">
              {t('settings.diagnostics', {
                cipher: diagnostics.data.cipherVersion,
                schema: diagnostics.data.schemaVersion,
                protection: screenProtectionAvailable() ? 'on' : 'missing',
              })}
            </AppText>
          ) : null}
          <AppText variant="caption" tone="muted">
            {t('settings.help', { email: brand.supportEmail })}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t('settings.copyright', { legalName: brand.legalName })}
          </AppText>
        </SettingsSection>

        <Button
          title={t('common.signOut')}
          variant="secondary"
          onPress={() => logout.mutate()}
          loading={logout.isPending}
          testID="logout-button"
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
