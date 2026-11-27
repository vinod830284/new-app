import type { Money } from '@/shared/utils/money';
import type {
  DateFormat,
  MeasurementUnit,
  Preferences,
  SizeSystem,
} from '@/core/preferences/preferences.schema';

import { labelForSize, type SizeChartId } from './sizeCharts';

/**
 * The formatting engine. Every date, time, price, number, size and length shown to a user goes
 * through here, driven by the user's preferences — never formatted ad hoc in a screen.
 *
 * Storage conventions it relies on:
 *  - money: integer minor units + currency (₹1,234.50 is { amountMinor: 123450, currency: 'INR' })
 *  - instants: ISO-8601 UTC strings; converted to the user's time zone only for display
 */
export interface ResolvedPreferences extends Omit<Preferences, 'timeZone' | 'timeFormat'> {
  /** IANA zone with 'device' already resolved. */
  timeZone: string;
  hour12: boolean;
}

/** Decimal places per currency (ISO-4217 minor units). */
const MINOR_UNITS: Record<Money['currency'], number> = { INR: 2 };

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();
function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(
  key: string,
  create: () => T,
): T {
  let formatter = cache.get(key) as T | undefined;
  if (!formatter) {
    formatter = create();
    cache.set(key, formatter);
  }
  return formatter;
}

export function localeOf(prefs: Pick<ResolvedPreferences, 'language' | 'region'>): string {
  return `${prefs.language}-${prefs.region}`;
}

function toDate(isoUtc: string): Date {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid ISO date: ${isoUtc}`);
  }
  return date;
}

/** Calendar parts of an instant AS SEEN IN a time zone. */
export function zonedParts(
  date: Date,
  timeZone: string,
): { year: string; month: string; day: string } {
  const parts = cached(
    `parts|${timeZone}`,
    () =>
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }),
  ).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? '';
  return { year: get('year'), month: get('month'), day: get('day') };
}

export interface MoneyFormatOptions {
  /** Whole units only (₹1,000 instead of ₹1,000.00), rounded down. For labels like price ranges. */
  wholeUnits?: boolean;
}

export function formatMoney(
  money: Money,
  prefs: ResolvedPreferences,
  options: MoneyFormatOptions = {},
): string {
  const scale = 10 ** MINOR_UNITS[money.currency];
  const digits = options.wholeUnits ? 0 : MINOR_UNITS[money.currency];
  const formatter = cached(
    `money|${localeOf(prefs)}|${money.currency}|${digits}`,
    () =>
      new Intl.NumberFormat(localeOf(prefs), {
        style: 'currency',
        currency: money.currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
  );
  const amount = money.amountMinor / scale;
  return formatter.format(options.wholeUnits ? Math.floor(amount) : amount);
}

export function formatNumber(value: number, prefs: ResolvedPreferences): string {
  return cached(`number|${localeOf(prefs)}`, () => new Intl.NumberFormat(localeOf(prefs))).format(
    value,
  );
}

export function formatDate(
  isoUtc: string,
  prefs: ResolvedPreferences,
  pattern: DateFormat = prefs.dateFormat,
): string {
  const date = toDate(isoUtc);
  if (pattern === 'D MMM YYYY') {
    return cached(
      `dmy|${localeOf(prefs)}|${prefs.timeZone}`,
      () =>
        new Intl.DateTimeFormat(localeOf(prefs), {
          timeZone: prefs.timeZone,
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
    ).format(date);
  }
  const { year, month, day } = zonedParts(date, prefs.timeZone);
  switch (pattern) {
    case 'DD/MM/YYYY':
      return `${day}/${month}/${year}`;
    case 'MM/DD/YYYY':
      return `${month}/${day}/${year}`;
    case 'YYYY-MM-DD':
      return `${year}-${month}-${day}`;
  }
}

export function formatTime(isoUtc: string, prefs: ResolvedPreferences): string {
  return cached(
    `time|${localeOf(prefs)}|${prefs.timeZone}|${prefs.hour12}`,
    () =>
      new Intl.DateTimeFormat(localeOf(prefs), {
        timeZone: prefs.timeZone,
        hour: 'numeric',
        minute: '2-digit',
        hour12: prefs.hour12,
      }),
  ).format(toDate(isoUtc));
}

export function formatDateTime(isoUtc: string, prefs: ResolvedPreferences): string {
  return `${formatDate(isoUtc, prefs)}, ${formatTime(isoUtc, prefs)}`;
}

export function formatSize(
  code: string,
  prefs: { sizeSystem: SizeSystem },
  chart?: SizeChartId,
): string {
  return labelForSize(code, prefs.sizeSystem, chart);
}

const CM_PER_INCH = 2.54;

/** Garment / body measurements are stored in centimetres. */
export function formatLength(
  cm: number,
  prefs: ResolvedPreferences & { measurementUnit: MeasurementUnit },
): string {
  if (prefs.measurementUnit === 'in') {
    const inches = Math.round((cm / CM_PER_INCH) * 10) / 10;
    return `${formatNumber(inches, prefs)} in`;
  }
  return `${formatNumber(Math.round(cm * 10) / 10, prefs)} cm`;
}

export interface Formatters {
  locale: string;
  money: (money: Money, options?: MoneyFormatOptions) => string;
  number: (value: number) => string;
  date: (isoUtc: string, pattern?: DateFormat) => string;
  time: (isoUtc: string) => string;
  dateTime: (isoUtc: string) => string;
  size: (code: string, chart?: SizeChartId) => string;
  length: (cm: number) => string;
}

export function createFormatters(prefs: ResolvedPreferences): Formatters {
  return {
    locale: localeOf(prefs),
    money: (money, options) => formatMoney(money, prefs, options),
    number: value => formatNumber(value, prefs),
    date: (iso, pattern) => formatDate(iso, prefs, pattern),
    time: iso => formatTime(iso, prefs),
    dateTime: iso => formatDateTime(iso, prefs),
    size: (code, chart) => formatSize(code, prefs, chart),
    length: cm => formatLength(cm, prefs),
  };
}
