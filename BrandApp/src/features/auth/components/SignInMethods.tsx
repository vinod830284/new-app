import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useFeatureFlag } from '@/core/remoteConfig/useRemoteConfig';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { spacing } from '@/shared/theme/tokens';

import { useExternalSignIn } from '../hooks/useAuthMutations';
import { authErrorMessage } from '../model/authMessages';
import type { ExternalProvider } from '../model/externalSignIn';

/** Google / Apple sign-in, each shown only when its remote flag is on. */
export function SignInMethods() {
  const { t } = useTranslation();
  const google = useFeatureFlag('authGoogle');
  const apple = useFeatureFlag('authApple') && Platform.OS === 'ios';
  const external = useExternalSignIn();

  const methods: { id: ExternalProvider; enabled: boolean; label: string }[] = [
    { id: 'google', enabled: google, label: t('auth.methods.google') },
    { id: 'apple', enabled: apple, label: t('auth.methods.apple') },
  ];
  const visible = methods.filter(method => method.enabled);
  if (!visible.length) {
    return null;
  }
  return (
    <View style={styles.container} testID="sign-in-methods">
      <AppText variant="caption" tone="muted" style={styles.center}>
        {t('auth.methods.or')}
      </AppText>
      {visible.map(method => (
        <Button
          key={method.id}
          title={method.label}
          variant="secondary"
          loading={external.isPending && external.variables === method.id}
          onPress={() => external.mutate(method.id)}
          testID={`sign-in-${method.id}`}
        />
      ))}
      {external.isError ? (
        <AppText tone="danger" accessibilityRole="alert" testID="sign-in-method-error">
          {authErrorMessage(external.error)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  center: { textAlign: 'center' },
});
