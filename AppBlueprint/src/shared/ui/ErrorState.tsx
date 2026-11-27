import React from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/shared/theme/tokens';

import { AppText } from './AppText';
import { Button } from './Button';

interface Props {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: Props) {
  return (
    <View style={styles.container} accessibilityRole="alert" testID="error-state">
      <AppText variant="subtitle">{title}</AppText>
      <AppText tone="muted" style={styles.message}>
        {message}
      </AppText>
      {onRetry ? (
        <Button title="Try again" variant="secondary" onPress={onRetry} testID="retry-button" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  message: { textAlign: 'center' },
});
