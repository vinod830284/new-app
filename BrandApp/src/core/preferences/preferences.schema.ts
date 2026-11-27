import { z } from 'zod';

import { currencyCodeSchema } from '@/shared/utils/money';

/**
 * The user's regional preferences. Today they live on the device (MMKV); once the
 * backend exists the same shape becomes part of the user profile and is synced, so
 * every field is validated and versioned.
 *
 * `timeZone: 'device'` and `timeFormat: 'device'` follow the phone (e.g. while travelling).
 */
export const SUPPORTED_LANGUAGES = ['en'] as const;
export const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'D MMM YYYY'] as const;
export const TIME_FORMATS = ['device', '12h', '24h'] as const;
export const WEEK_STARTS = ['monday', 'sunday', 'saturday'] as const;
export const SIZE_SYSTEMS = ['IN', 'UK', 'US', 'EU'] as const;
export const MEASUREMENT_UNITS = ['cm', 'in'] as const;

/** Offered in Settings; any valid IANA zone is accepted from the backend. */
export const COMMON_TIME_ZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
] as const;

export function isValidTimeZone(zone: string): boolean {
  try {
    // eslint-disable-next-line no-restricted-syntax -- validation only, not formatting
    return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone.length > 0;
  } catch {
    return false;
  }
}

export const preferencesSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  /** ISO-3166 country; drives number grouping (en-IN → 1,23,456) and regional defaults. */
  region: z.string().regex(/^[A-Z]{2}$/),
  currency: currencyCodeSchema,
  timeZone: z.union([z.literal('device'), z.string().refine(isValidTimeZone, 'unknown time zone')]),
  dateFormat: z.enum(DATE_FORMATS),
  timeFormat: z.enum(TIME_FORMATS),
  firstDayOfWeek: z.enum(WEEK_STARTS),
  sizeSystem: z.enum(SIZE_SYSTEMS),
  measurementUnit: z.enum(MEASUREMENT_UNITS),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type Language = Preferences['language'];
export type DateFormat = Preferences['dateFormat'];
export type TimeFormat = Preferences['timeFormat'];
export type SizeSystem = Preferences['sizeSystem'];
export type MeasurementUnit = Preferences['measurementUnit'];
