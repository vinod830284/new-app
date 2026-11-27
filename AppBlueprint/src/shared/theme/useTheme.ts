import { useColorScheme } from 'react-native';

import { darkColors, lightColors, type ColorScheme } from './tokens';

export interface Theme {
  dark: boolean;
  colors: ColorScheme;
}

const LIGHT: Theme = { dark: false, colors: lightColors };
const DARK: Theme = { dark: true, colors: darkColors };

/** Follows the OS appearance. Theme objects are module constants (stable identity). */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}
