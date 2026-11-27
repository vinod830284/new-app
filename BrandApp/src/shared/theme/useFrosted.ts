import { useMemo } from 'react';

import { withAlpha } from './color';
import { glass } from './tokens';
import { useTheme } from './useTheme';

/**
 * Frosted fill for list rows and small cards: a see-through theme surface plus a light rim (the edge of
 * the glass catching the light). Cheaper than native glass in long lists; the colour field still shows.
 */
export function useFrosted(): { backgroundColor: string; borderColor: string } {
  const { colors, dark } = useTheme();
  return useMemo(
    () => ({
      backgroundColor: withAlpha(colors.surface, dark ? glass.frostedDark : glass.frosted),
      borderColor: dark ? glass.rimDark : glass.rimLight,
    }),
    [colors.surface, dark],
  );
}
