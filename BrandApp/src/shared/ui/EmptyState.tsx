import React from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme/tokens';

import { AppText } from './AppText';

export function EmptyState({ title, message }: { title: string; message?: string }) {
  return (
    <View style={styles.container} testID="empty-state">
      <AppText variant="subtitle">{title}</AppText>
      {message ? (
        <AppText tone="muted" style={styles.message}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  message: { textAlign: 'center' },
});
