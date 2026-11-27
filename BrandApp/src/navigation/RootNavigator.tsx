import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { withScreenErrorBoundary } from '@/core/errors/ErrorBoundary';
import { authService, can, useCurrentUser, useSessionStatus } from '@/features/auth';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useTheme } from '@/shared/theme/useTheme';

import { linking } from './linking';
import { AppTabs } from './AppTabs';
import { navigationRef } from './navigationRef';
import { Routes } from './routes';
import type { RootStackParamList } from './types';
import { useNavigationTelemetry } from './useNavigationTelemetry';

const Stack = createNativeStackNavigator<RootStackParamList>();
/** Its own boundary: a crash in the tab container must not take the whole app down. */
const AppTabsWithBoundary = withScreenErrorBoundary(AppTabs, 'AppTabs');

/**
 * Auth gating by rendering different screen sets (React Navigation's recommended pattern):
 * unauthenticated users cannot reach the app via back navigation or deep links, and signing out
 * removes the authenticated stack from history. Role/permission gating happens in AppTabs.
 * Headers are the app's own (AppHeader inside each screen); navigation headers are off.
 */
export function RootNavigator() {
  const { t } = useTranslation();
  const status = useSessionStatus();
  const canSell = can(useCurrentUser(), 'seller:manage-products');
  const { dark, colors } = useTheme();
  const telemetry = useNavigationTelemetry();

  const navigationTheme = useMemo<NavTheme>(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [dark, colors]);

  if (status === 'restoring') {
    return <LoadingState label={t('startup.restoringSession')} />;
  }
  if (status === 'restore_failed') {
    // The stored session is kept; retrying usually works (transient storage/network problem).
    return (
      <ErrorState
        title={t('startup.restoreFailedTitle')}
        message={t('startup.restoreFailedMessage')}
        retryLabel={t('common.tryAgain')}
        onRetry={() => {
          authService.retryRestore().catch(() => undefined);
        }}
      />
    );
  }
  if (status === 'locked') {
    // The session is sealed behind app lock: render nothing until AppLockGate unlocks it.
    return null;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      theme={navigationTheme}
      onReady={telemetry.onReady}
      onStateChange={telemetry.onStateChange}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {status !== 'authenticated' ? (
          <Stack.Screen
            name="Login"
            component={Routes.Login}
            options={{ animationTypeForReplace: 'pop' }}
          />
        ) : (
          // Tabs depend on mode AND the user's permissions (see AppTabs): seller screens simply
          // don't exist for users without `seller:dashboard`, so links and back can't reach them.
          <>
            <Stack.Screen name="App" component={AppTabsWithBoundary} />
            <Stack.Screen name="ProductDetail" component={Routes.ProductDetail} />
            <Stack.Screen name="Search" component={Routes.Search} />
            <Stack.Screen name="Checkout" component={Routes.Checkout} />
            <Stack.Screen name="AddressForm" component={Routes.AddressForm} />
            <Stack.Screen
              name="OrderPlaced"
              component={Routes.OrderPlaced}
              options={{ gestureEnabled: false }} // no swipe back into a finished checkout
            />
            <Stack.Screen name="Orders" component={Routes.Orders} />
            <Stack.Screen name="OrderDetail" component={Routes.OrderDetail} />
            {canSell ? (
              // Seller-only routes exist only for users with seller:manage-products.
              <>
                <Stack.Screen name="ProductEditor" component={Routes.ProductEditor} />
                <Stack.Screen name="SellerOrderDetail" component={Routes.SellerOrderDetail} />
              </>
            ) : null}
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
