import { create } from 'zustand';

import { darkColors, lightColors, type ColorScheme } from './tokens';

/**
 * Runtime colour schemes. Starts with the bundled tokens; the app layer replaces them with the
 * app-config API's `theme` (already validated there). Not persisted: the config cache is.
 */
interface ThemeState {
  light: ColorScheme;
  dark: ColorScheme;
  setSchemes: (schemes: { light: ColorScheme; dark: ColorScheme }) => void;
}

export const useThemeStore = create<ThemeState>(set => ({
  light: lightColors,
  dark: darkColors,
  setSchemes: ({ light, dark }) => set({ light, dark }),
}));
