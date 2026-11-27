import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { brand } from '@/core/config/brand';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';
import { spacing } from '@/shared/theme/tokens';

/**
 * Shown (with no way past it) when the device or app fails an integrity check that the
 * threat policy marks as `block`. The reason is deliberately generic: telling an attacker
 * which check fired helps them bypass it.
 */
export function DeviceNotSecureScreen() {
  const { t } = useTranslation();
  return (
    <Screen>
      <View style={styles.container} testID="device-not-secure">
        <AppText variant="title" accessibilityRole="header">
          {t('security.notSecureTitle')}
        </AppText>
        <AppText tone="muted" style={styles.center}>
          {t('security.notSecureMessage', { brand: brand.displayName })}
        </AppText>
        <AppText variant="caption" tone="muted" style={styles.center}>
          {t('security.contact', { email: brand.supportEmail })}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  center: { textAlign: 'center' },
});
