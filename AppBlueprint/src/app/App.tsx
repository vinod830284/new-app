import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppUpdateGate } from '@/core/appUpdate/AppUpdateGate';
import { ErrorBoundary } from '@/core/errors/ErrorBoundary';
import { crashReporter } from '@/core/monitoring/crashReporter';
import { queryClient } from '@/core/query/queryClient';
import { RootNavigator } from '@/navigation/RootNavigator';
import { useTheme } from '@/shared/theme/useTheme';

import { OfflineBanner } from './OfflineBanner';

/**
 * Composition root. Provider order (outer → inner):
 *   ErrorBoundary  – last-resort fallback for anything below, reported to crash reporting
 *   SafeArea       – insets for every screen
 *   QueryClient    – server-state cache
 *   AppUpdateGate  – blocks the app below the backend's minimum supported version
 *   RootNavigator  – auth-gated navigation tree
 */
function AppRoot() {
  const { dark } = useTheme();
  return (
    <ErrorBoundary name="root">
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
          <View style={styles.flex}>
            <AppUpdateGate>
              <RootNavigator />
            </AppUpdateGate>
            <OfflineBanner />
          </View>
        </QueryClientProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

export const App = crashReporter.wrap(AppRoot);
