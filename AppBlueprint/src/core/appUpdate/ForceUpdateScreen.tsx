import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { runSafely } from '@/core/errors/globalErrorHandlers';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Screen } from '@/shared/ui/Screen';
import { spacing } from '@/shared/theme/tokens';

import { openStore } from './openStore';

interface Props {
  storeUrl: string;
  minimumVersion: string;
  message?: string;
}

/** Blocking screen: the app cannot be used below the backend's minimum version. */
export function ForceUpdateScreen({ storeUrl, minimumVersion, message }: Props) {
  useEffect(() => {
    analytics.track('force_update_shown', { minimum_version: minimumVersion });
  }, [minimumVersion]);

  const onUpdate = () => {
    analytics.track('update_store_opened', { type: 'force' });
    runSafely(openStore(storeUrl), 'open-store');
  };

  return (
    <Screen>
      <View style={styles.container} testID="force-update-screen">
        <AppText variant="title" accessibilityRole="header">
          Update required
        </AppText>
        <AppText variant="body" tone="muted" style={styles.message}>
          {message ?? 'This version is no longer supported. Please update to continue.'}
        </AppText>
        <Button title="Update now" onPress={onUpdate} testID="force-update-button" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  message: { marginBottom: spacing.md },
});
