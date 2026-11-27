import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useThemeStore } from './themeStore';
import type { ColorScheme } from './tokens';

export interface Theme {
  dark: boolean;
  colors: ColorScheme;
}

/** Follows the OS appearance; colours come from the (config-driven) theme store. Stable identity. */
export function useTheme(): Theme {
  const dark = useColorScheme() === 'dark';
  const colors = useThemeStore(state => (dark ? state.dark : state.light));
  return useMemo(() => ({ dark, colors }), [dark, colors]);
}
