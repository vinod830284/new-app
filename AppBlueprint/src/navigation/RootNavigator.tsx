import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';

import { useSessionStatus } from '@/features/auth';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useTheme } from '@/shared/theme/useTheme';

import { linking } from './linking';
import { MainTabs } from './MainTabs';
import { navigationRef } from './navigationRef';
import { Routes } from './routes';
import type { RootStackParamList } from './types';
import { useNavigationTelemetry } from './useNavigationTelemetry';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Auth gating by rendering different screen sets (React Navigation's recommended
 * pattern): unauthenticated users cannot reach Main via back navigation or deep
 * links, and signing out removes the authenticated stack from history.
 */
export function RootNavigator() {
  const status = useSessionStatus();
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
    return <LoadingState label="Restoring your session…" />;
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
        {status === 'authenticated' ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <Stack.Screen
            name="Login"
            component={Routes.Login}
            options={{ animationTypeForReplace: 'pop' }}
          />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
