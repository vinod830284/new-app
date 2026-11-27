import { defaultPreferences } from './deviceDefaults';
import { sanitizePreferences, usePreferencesStore } from './preferencesStore';

const device = (country: string, usesMetric = true, languageTags = ['en-' + country]) => ({
  country,
  usesMetric,
  languageTags,
});

describe('defaultPreferences (from the device)', () => {
  it('India: INR, DD/MM/YYYY, week starts Sunday, IN sizes, cm', () => {
    expect(defaultPreferences(device('IN'))).toEqual({
      language: 'en',
      region: 'IN',
      currency: 'INR',
      timeZone: 'device',
      dateFormat: 'DD/MM/YYYY',
      timeFormat: 'device',
      firstDayOfWeek: 'sunday',
      sizeSystem: 'IN',
      measurementUnit: 'cm',
    });
  });

  it.each([
    ['US', { dateFormat: 'MM/DD/YYYY', sizeSystem: 'US', firstDayOfWeek: 'sunday' }],
    ['GB', { dateFormat: 'DD/MM/YYYY', sizeSystem: 'UK', firstDayOfWeek: 'monday' }],
    ['DE', { sizeSystem: 'EU', firstDayOfWeek: 'monday' }],
    ['AE', { firstDayOfWeek: 'saturday', sizeSystem: 'IN' }],
  ])('%s', (country, expected) => {
    expect(defaultPreferences(device(country))).toMatchObject(expected);
  });

  it('uses inches on imperial devices and falls back to English/India for unknown input', () => {
    expect(defaultPreferences(device('US', false)).measurementUnit).toBe('in');
    expect(
      defaultPreferences({ country: '', usesMetric: true, languageTags: ['xx-YY'] }),
    ).toMatchObject({
      language: 'en',
      region: 'IN',
    });
  });
});

describe('sanitizePreferences', () => {
  const defaults = defaultPreferences(device('IN'));

  it('keeps valid stored values', () => {
    expect(
      sanitizePreferences({ ...defaults, dateFormat: 'YYYY-MM-DD' }, defaults).dateFormat,
    ).toBe('YYYY-MM-DD');
  });

  it('resets only the broken fields (corrupt or old data never breaks formatting)', () => {
    const result = sanitizePreferences(
      { ...defaults, dateFormat: 'YYYY-MM-DD', timeZone: 'Mars/Olympus', sizeSystem: 'XX' },
      defaults,
    );
    expect(result).toMatchObject({
      dateFormat: 'YYYY-MM-DD',
      timeZone: 'device',
      sizeSystem: 'IN',
    });
  });

  it('accepts any valid IANA zone (backend may send zones not offered in Settings)', () => {
    expect(
      sanitizePreferences({ ...defaults, timeZone: 'Pacific/Auckland' }, defaults).timeZone,
    ).toBe('Pacific/Auckland');
  });

  it('survives garbage', () => {
    expect(sanitizePreferences('garbage', defaults)).toEqual(defaults);
    expect(sanitizePreferences(null, defaults)).toEqual(defaults);
  });
});

describe('preferences store', () => {
  beforeEach(() => usePreferencesStore.getState().resetToDeviceDefaults());

  it('updates valid fields and ignores invalid ones', () => {
    usePreferencesStore.getState().update({ timeFormat: '24h' });
    expect(usePreferencesStore.getState().preferences.timeFormat).toBe('24h');
    usePreferencesStore.getState().update({ timeZone: 'Not/AZone' });
    expect(usePreferencesStore.getState().preferences.timeZone).toBe('device');
  });

  it('rejects an invalid profile from the backend wholesale', () => {
    expect(usePreferencesStore.getState().replace({ language: 'en' })).toBe(false);
  });
});
