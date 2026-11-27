import { createContext, useContext } from 'react';

/**
 * Height of the floating glass tab bar (incl. the home-indicator inset), provided by the tab
 * navigator. Content scrolls UNDER the bar (so the glass has something to refract); scrollable
 * screens add this to their content's bottom padding so the last item can still clear the bar,
 * and sticky bottom bars sit above it. 0 outside the tabs (pushed screens have no tab bar).
 */
export const FloatingBarInsetContext = createContext(0);

export function useFloatingBarInset(): number {
  return useContext(FloatingBarInsetContext);
}
