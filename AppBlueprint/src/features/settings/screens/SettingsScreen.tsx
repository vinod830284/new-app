import React from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { appInfo } from '@/core/config/appInfo';
import { useCurrentUser, useLogout } from '@/features/auth';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Screen } from '@/shared/ui/Screen';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { usePreferencesStore } from '../model/preferencesStore';

export function SettingsScreen() {
  const { colors } = useTheme();
  const user = useCurrentUser();
  const logout = useLogout();
  const analyticsEnabled = usePreferencesStore(state => state.analyticsEnabled);
  const setAnalyticsEnabled = usePreferencesStore(state => state.setAnalyticsEnabled);

  const sectionStyle = [
    styles.section,
    { backgroundColor: colors.surface, borderColor: colors.border },
  ];

  return (
    <Screen edges={['left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={sectionStyle}>
          <AppText variant="caption" tone="muted">
            Signed in as
          </AppText>
          <AppText variant="subtitle">{user?.displayName ?? '—'}</AppText>
        </View>

        <View style={[sectionStyle, styles.row]}>
          <View style={styles.flex}>
            <AppText>Share usage analytics</AppText>
            <AppText variant="caption" tone="muted">
              Anonymous usage data helps us improve the app.
            </AppText>
          </View>
          <Switch
            value={analyticsEnabled}
            onValueChange={setAnalyticsEnabled}
            accessibilityLabel="Share usage analytics"
            testID="analytics-toggle"
          />
        </View>

        <View style={sectionStyle} testID="app-info">
          <AppText variant="caption" tone="muted">
            Version {appInfo.version} ({appInfo.buildNumber}) · {appInfo.environment}
          </AppText>
        </View>

        <Button
          title="Sign out"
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
  section: {
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
