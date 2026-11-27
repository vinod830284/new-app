import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppUpdateGate } from '@/core/appUpdate/AppUpdateGate';
import { ErrorBoundary } from '@/core/errors/ErrorBoundary';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { queryClient } from '@/core/query/queryClient';
import { RootNavigator } from '@/navigation/RootNavigator';
import { PortalHost } from '@/shared/ui/Portal';
import { useTheme } from '@/shared/theme/useTheme';

import { AppConfigEffects } from './AppConfigEffects';
import { AppLockGate } from './AppLockGate';
import { DatabaseGate } from './DatabaseGate';

import { OfflineBanner } from './OfflineBanner';
import { SecurityGate } from './SecurityGate';
import { SplashOverlay } from './SplashOverlay';

/**
 * Composition root. Provider order (outer → inner):
 *   ErrorBoundary  – last-resort fallback for anything below, reported to crash reporting
 *   SafeArea       – insets for every screen
 *   QueryClient    – server-state cache
 *   SecurityGate   – blocks compromised devices / tampered apps (runtime integrity)
 *   AppUpdateGate  – blocks the app below the backend's minimum supported version
 *   DatabaseGate   – opens/migrates/seeds the encrypted local database
 *   AppLockGate    – biometric/passcode lock after inactivity (signed-in users)
 *   PortalHost     – drawers/sheets above screens, under the lock overlay
 *   RootNavigator  – auth-gated navigation tree
 * Siblings: SplashOverlay (animated brand splash until startup is done) and AppConfigEffects
 * (applies the app-config API's theme and copy).
 */
function AppRoot() {
  const { dark } = useTheme();
  return (
    <ErrorBoundary name="root">
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
          <View style={styles.flex}>
            <SecurityGate>
              <AppUpdateGate>
                <DatabaseGate>
                  <AppLockGate>
                    {/* Drawers render here: above screens and tab bar, below the lock overlay. */}
                    <PortalHost>
                      <RootNavigator />
                    </PortalHost>
                  </AppLockGate>
                </DatabaseGate>
              </AppUpdateGate>
            </SecurityGate>
            <OfflineBanner />
            <SplashOverlay />
          </View>
          <AppConfigEffects />
        </QueryClientProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

export const App = crashReporter.wrap(AppRoot);
