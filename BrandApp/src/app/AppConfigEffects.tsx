import { useEffect } from 'react';

import { applyStringOverrides } from '@/core/i18n/i18n';
import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { useThemeStore } from '@/shared/theme/themeStore';

/**
 * Applies the app-config API's look and copy to the running app: the theme store (colours) and
 * i18next (string overrides). Lives in app/ because it connects core (config, i18n) with shared
 * (theme). Renders nothing.
 */
export function AppConfigEffects() {
  const theme = useAppConfig('theme');
  const strings = useAppConfig('strings');

  useEffect(() => {
    useThemeStore.getState().setSchemes(theme);
  }, [theme]);

  useEffect(() => {
    applyStringOverrides(strings);
  }, [strings]);

  return null;
}
