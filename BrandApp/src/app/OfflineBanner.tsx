import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useIsOnline } from '@/core/network/networkStatus';
import { Banner } from '@/shared/ui/Banner';

/** Overlay so it never shifts layout; queries pause/resume automatically via onlineManager. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const isOnline = useIsOnline();
  const insets = useSafeAreaInsets();
  if (isOnline) {
    return null;
  }
  return (
    <View style={[styles.overlay, { paddingTop: insets.top }]} pointerEvents="none">
      <Banner message={t('startup.offline')} testID="offline-banner" />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
});
