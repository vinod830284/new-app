import { money } from '@/shared/utils/money';

import { createFormatters, type ResolvedPreferences } from './formatters';
import { resolvePreferences } from './useFormatters';

const base: ResolvedPreferences = {
  language: 'en',
  region: 'IN',
  currency: 'INR',
  timeZone: 'Asia/Kolkata',
  hour12: true,
  dateFormat: 'DD/MM/YYYY',
  firstDayOfWeek: 'sunday',
  sizeSystem: 'IN',
  measurementUnit: 'cm',
};
const fmt = (overrides: Partial<ResolvedPreferences> = {}) =>
  createFormatters({ ...base, ...overrides });

// 20:30 UTC on 9 March = 02:00 on 10 March in India (UTC+05:30): the DAY changes with the zone.
const LATE_EVENING_UTC = '2026-03-09T20:30:00.000Z';

describe('money', () => {
  it('formats integer paise as rupees with Indian digit grouping (lakhs)', () => {
    expect(fmt().money(money(12345650))).toBe('₹1,23,456.50');
    expect(fmt().money(money(0))).toBe('₹0.00');
    expect(fmt().money(money(99))).toBe('₹0.99');
    expect(fmt().money(money(100000), { wholeUnits: true })).toBe('₹1,000');
    expect(fmt().money(money(99999), { wholeUnits: true })).toBe('₹999');
  });

  it('follows the region for grouping', () => {
    expect(fmt({ region: 'US' }).money(money(12345650))).toBe('₹123,456.50');
  });
});

describe('dates and times in the user time zone', () => {
  it('converts UTC to the user zone before taking the calendar date', () => {
    expect(fmt().date(LATE_EVENING_UTC)).toBe('10/03/2026');
    expect(fmt({ timeZone: 'Europe/London' }).date(LATE_EVENING_UTC)).toBe('09/03/2026');
  });

  it.each([
    ['DD/MM/YYYY', '10/03/2026'],
    ['MM/DD/YYYY', '03/10/2026'],
    ['YYYY-MM-DD', '2026-03-10'],
    ['D MMM YYYY', '10 Mar 2026'],
  ] as const)('pattern %s', (pattern, expected) => {
    expect(fmt().date(LATE_EVENING_UTC, pattern)).toBe(expected);
  });

  it('honours 12/24-hour preference', () => {
    expect(fmt({ hour12: true }).time(LATE_EVENING_UTC)).toMatch(/^2:00\s?am$/i);
    expect(fmt({ hour12: false }).time(LATE_EVENING_UTC)).toBe('02:00');
  });

  it('rejects invalid timestamps instead of rendering "Invalid Date"', () => {
    expect(() => fmt().date('not-a-date')).toThrow(RangeError);
  });
});

describe('sizes and lengths', () => {
  it.each([
    ['IN', '10'],
    ['UK', '10'],
    ['US', '6'],
    ['EU', '38'],
  ] as const)('women’s dress 10 in %s is %s', (sizeSystem, expected) => {
    expect(fmt({ sizeSystem }).size('10', 'womensDress')).toBe(expected);
  });

  it('converts waist sizes to EU and keeps letter sizes as-is', () => {
    expect(fmt({ sizeSystem: 'EU' }).size('32', 'waist')).toBe('48');
    expect(fmt({ sizeSystem: 'US' }).size('M', 'alpha')).toBe('M');
  });

  it('falls back to the stored size when a chart has no mapping', () => {
    expect(fmt({ sizeSystem: 'US' }).size('22', 'womensDress')).toBe('22');
    expect(fmt({ sizeSystem: 'EU' }).size('Free Size')).toBe('Free Size');
  });

  it('shows measurements in the preferred unit', () => {
    expect(fmt().length(96)).toBe('96 cm');
    expect(fmt({ measurementUnit: 'in' }).length(96)).toBe('37.8 in');
  });
});

describe('resolvePreferences', () => {
  const prefs = { ...base, timeZone: 'device', timeFormat: 'device' } as const;
  const { hour12: _h, ...withoutResolved } = prefs;

  it('follows the device for "device" values', () => {
    const resolved = resolvePreferences(withoutResolved, {
      timeZone: 'America/New_York',
      uses24Hour: true,
    });
    expect(resolved).toMatchObject({ timeZone: 'America/New_York', hour12: false });
  });

  it('uses explicit choices over the device', () => {
    const resolved = resolvePreferences(
      { ...withoutResolved, timeZone: 'Asia/Dubai', timeFormat: '12h' },
      { timeZone: 'America/New_York', uses24Hour: true },
    );
    expect(resolved).toMatchObject({ timeZone: 'Asia/Dubai', hour12: true });
  });
});
