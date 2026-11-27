import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { brand } from '@/core/config/brand';
import { useKillSwitch } from '@/core/remoteConfig/useRemoteConfig';
import {
  authErrorMessage,
  authService,
  can,
  devAdminAvailable,
  useActiveRole,
  useApplyForSeller,
  useCurrentUser,
  useDecideSellerApplication,
} from '@/features/auth';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';
import { spacing } from '@/shared/theme/tokens';

/**
 * Selling, from the account's point of view: apply → pending → approved (role switcher) / rejected
 * (apply again). Approval is an admin decision on the backend; dev builds simulate it here.
 */
export function SellerAccountCard() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const role = useActiveRole();
  const paused = useKillSwitch('sellerOnboarding');
  const apply = useApplyForSeller();
  const decide = useDecideSellerApplication();
  const [storeName, setStoreName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();

  if (!user) {
    return null;
  }
  const status = user.seller?.status;

  if (can(user, 'seller:dashboard')) {
    return (
      <View style={styles.container} testID="seller-approved">
        <AppText>{t('seller.approved', { store: user.seller?.storeName })}</AppText>
        <Button
          title={role === 'seller' ? t('seller.switchToShopping') : t('seller.switchToSelling')}
          onPress={() => authService.setRole(role === 'seller' ? 'buyer' : 'seller')}
          testID="role-switch"
        />
      </View>
    );
  }

  if (status === 'pending') {
    return (
      <View style={styles.container} testID="seller-pending">
        <AppText>{t('seller.pending', { store: user.seller?.storeName })}</AppText>
        {__DEV__ && devAdminAvailable ? (
          <View style={styles.row}>
            <Button
              title={t('seller.devApprove')}
              onPress={() => decide.mutate('approved')}
              testID="dev-approve"
            />
            <Button
              title={t('seller.devReject')}
              variant="secondary"
              onPress={() => decide.mutate('rejected')}
              testID="dev-reject"
            />
          </View>
        ) : null}
      </View>
    );
  }

  if (status === 'suspended') {
    return <AppText testID="seller-suspended">{t('seller.suspended')}</AppText>;
  }

  if (paused) {
    return <AppText testID="seller-paused">{t('seller.applicationsPaused')}</AppText>;
  }

  const submit = () => {
    if (!storeName.trim()) {
      setNameError(t('seller.storeNameRequired'));
      return;
    }
    setNameError(undefined);
    apply.mutate(storeName);
  };

  return (
    <View style={styles.container} testID="seller-apply">
      <AppText>
        {status === 'rejected'
          ? t('seller.rejected')
          : t('seller.becomeSeller', { brand: brand.displayName })}
      </AppText>
      <TextField
        label={t('seller.storeName')}
        value={storeName}
        onChangeText={setStoreName}
        error={nameError}
        testID="seller-store-name"
      />
      {apply.isError ? (
        <AppText tone="danger" accessibilityRole="alert">
          {authErrorMessage(apply.error)}
        </AppText>
      ) : null}
      <Button
        title={t('seller.apply')}
        onPress={submit}
        loading={apply.isPending}
        testID="seller-apply-submit"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
});
