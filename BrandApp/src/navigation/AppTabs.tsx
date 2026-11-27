import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useMemo, useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { can, useActiveRole, useCurrentUser } from '@/features/auth';
import { useCartCount } from '@/features/orders';

import { FloatingBarInsetContext } from '@/shared/ui/FloatingBarInset';

import { AppTabBar, floatingTabBarHeight } from './AppTabBar';
import { TAB_SCREENS } from './routes';
import type { AppTabParamList } from './types';
import { visibleTabs } from './visibleTabs';

const Tab = createBottomTabNavigator<AppTabParamList>();
const renderTabBar = (props: BottomTabBarProps) => <AppTabBar {...props} />;

/**
 * Tabs from the app config (buyer or seller list, by mode), filtered by the permissions the user API
 * returned. Changing tabs, their order or labels is a config change, not a release.
 */
export function AppTabs() {
  const navigation = useAppConfig('navigation');
  const role = useActiveRole();
  const user = useCurrentUser();
  // Subscribes to language changes AND API string overrides (bundles replaced at runtime).
  const { t, i18n } = useTranslation();
  const bagCount = useCartCount();
  const barInset = floatingTabBarHeight(useSafeAreaInsets().bottom);

  const tabs = useMemo(
    () =>
      visibleTabs(role === 'seller' ? navigation.sellerTabs : navigation.buyerTabs, permission =>
        can(user, permission),
      ),
    [navigation, role, user],
  );

  // Switching mode lands on that mode's first tab (otherwise a tab both modes share, like
  // Account, stays focused and the switch looks like it did nothing).
  const rootNavigation = useNavigation();
  const previousRole = useRef(role);
  useEffect(() => {
    if (previousRole.current !== role && tabs[0]) {
      rootNavigation.navigate('App', { screen: tabs[0].id });
    }
    previousRole.current = role;
  }, [role, tabs, rootNavigation]);

  return (
    <FloatingBarInsetContext.Provider value={barInset}>
      <Tab.Navigator
        // Remount when the tab set changes (role switch / new permissions) so state can't point at a
        // tab that no longer exists.
        key={tabs.map(tab => tab.id).join('|')}
        tabBar={renderTabBar}
        screenOptions={{ headerShown: false }}
      >
        {tabs.map(tab => (
          <Tab.Screen
            key={tab.id}
            name={tab.id}
            component={TAB_SCREENS[tab.id]}
            options={{
              title: i18n.exists(tab.labelKey) ? t(tab.labelKey as never) : tab.id,
              tabBarButtonTestID: `tab-${tab.id}`,
              tabBarBadge: tab.id === 'bag' && bagCount > 0 ? bagCount : undefined,
              // Read by AppTabBar.
              ...({ iconName: tab.icon } as object),
            }}
          />
        ))}
      </Tab.Navigator>
    </FloatingBarInsetContext.Provider>
  );
}
