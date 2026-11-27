import { useMemo } from 'react';

import { deviceTimeZone, deviceUses24HourClock } from '@/core/preferences/deviceDefaults';
import type { Preferences } from '@/core/preferences/preferences.schema';
import { usePreferences } from '@/core/preferences/preferencesStore';

import { createFormatters, type Formatters, type ResolvedPreferences } from './formatters';

export function resolvePreferences(
  prefs: Preferences,
  device: { timeZone: string; uses24Hour: boolean },
): ResolvedPreferences {
  const { timeZone, timeFormat, ...rest } = prefs;
  return {
    ...rest,
    timeZone: timeZone === 'device' ? device.timeZone : timeZone,
    hour12: timeFormat === 'device' ? !device.uses24Hour : timeFormat === '12h',
  };
}

/** The only way screens format money, dates, times, numbers, sizes and lengths. */
export function useFormatters(): Formatters {
  const prefs = usePreferences();
  return useMemo(
    () =>
      createFormatters(
        resolvePreferences(prefs, {
          timeZone: deviceTimeZone(),
          uses24Hour: deviceUses24HourClock(),
        }),
      ),
    [prefs],
  );
}
