import React, { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { appInfo } from '@/core/config/appInfo';
import { useRemoteConfig } from '@/core/remoteConfig/useRemoteConfig';
import { LoadingState } from '@/shared/ui/LoadingState';

import { evaluateUpdate } from './evaluateUpdate';
import { ForceUpdateScreen } from './ForceUpdateScreen';
import { SoftUpdateBanner } from './SoftUpdateBanner';

/**
 * App launch → fetch app config → compare installed version → force/soft/none.
 *
 * - Cached config is applied synchronously, so enforcement works offline.
 * - First launch with no cache waits for the config request (5s timeout), then
 *   falls back to defaults — the app is never stuck on a spinner.
 * - Re-evaluated whenever the config refreshes (e.g. on foreground).
 */
export function AppUpdateGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { data, isPending } = useRemoteConfig();
  const [softDismissed, setSoftDismissed] = useState(false);

  const decision = useMemo(
    () => (data ? evaluateUpdate(appInfo.version, data.config.update[appInfo.platform]) : null),
    [data],
  );

  if (isPending || !decision) {
    return <LoadingState label={t('startup.starting')} />;
  }

  if (decision.status === 'force') {
    return (
      <ForceUpdateScreen
        storeUrl={decision.storeUrl}
        minimumVersion={decision.minimumVersion}
        message={data?.config.update.message}
      />
    );
  }

  return (
    <View style={styles.container}>
      {children}
      {decision.status === 'soft' && !softDismissed ? (
        <SoftUpdateBanner
          storeUrl={decision.storeUrl}
          latestVersion={decision.latestVersion}
          onDismiss={() => setSoftDismissed(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
