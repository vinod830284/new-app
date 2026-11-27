import * as Localize from 'react-native-localize';

import { DEFAULT_CURRENCY } from '@/shared/utils/money';

import { SUPPORTED_LANGUAGES, type Preferences, type SizeSystem } from './preferences.schema';

/** Regions whose calendars start on Sunday/Saturday (CLDR); everyone else starts on Monday. */
const SUNDAY_FIRST = new Set(['IN', 'US', 'CA', 'JP', 'BR', 'MX', 'PH', 'IL', 'ZA', 'AU']);
const SATURDAY_FIRST = new Set(['AE', 'EG', 'SA', 'QA', 'KW', 'OM', 'BH']);
const MONTH_FIRST = new Set(['US', 'PH']);
const EU = new Set([
  'AT',
  'BE',
  'DE',
  'DK',
  'ES',
  'FI',
  'FR',
  'GR',
  'IE',
  'IT',
  'NL',
  'PL',
  'PT',
  'SE',
]);

function sizeSystemFor(region: string): SizeSystem {
  if (region === 'GB') return 'UK';
  if (region === 'US') return 'US';
  if (EU.has(region)) return 'EU';
  return 'IN';
}

export interface DeviceSnapshot {
  languageTags: string[];
  country: string;
  usesMetric: boolean;
}

export function readDevice(): DeviceSnapshot {
  return {
    languageTags: Localize.getLocales().map(locale => locale.languageTag),
    country: Localize.getCountry(),
    usesMetric: Localize.usesMetricSystem(),
  };
}

/** Pure: device facts → first-launch preferences. Unknown/unsupported values fall back to India. */
export function defaultPreferences(device: DeviceSnapshot): Preferences {
  const region = /^[A-Z]{2}$/.test(device.country) ? device.country : 'IN';
  const language =
    SUPPORTED_LANGUAGES.find(lang => device.languageTags.some(tag => tag.split('-')[0] === lang)) ??
    'en';
  return {
    language,
    region,
    currency: DEFAULT_CURRENCY,
    timeZone: 'device',
    dateFormat: MONTH_FIRST.has(region) ? 'MM/DD/YYYY' : 'DD/MM/YYYY',
    timeFormat: 'device',
    firstDayOfWeek: SATURDAY_FIRST.has(region)
      ? 'saturday'
      : SUNDAY_FIRST.has(region)
      ? 'sunday'
      : 'monday',
    sizeSystem: sizeSystemFor(region),
    measurementUnit: device.usesMetric ? 'cm' : 'in',
  };
}

export function deviceTimeZone(): string {
  return Localize.getTimeZone();
}

export function deviceUses24HourClock(): boolean {
  return Localize.uses24HourClock();
}
