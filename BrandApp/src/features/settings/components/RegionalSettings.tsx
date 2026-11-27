import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormatters } from '@/core/format/useFormatters';
import { deviceTimeZone } from '@/core/preferences/deviceDefaults';
import {
  COMMON_TIME_ZONES,
  DATE_FORMATS,
  MEASUREMENT_UNITS,
  SIZE_SYSTEMS,
  SUPPORTED_LANGUAGES,
  TIME_FORMATS,
  WEEK_STARTS,
} from '@/core/preferences/preferences.schema';
import { usePreferences, usePreferencesStore } from '@/core/preferences/preferencesStore';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ChoiceChips } from '@/shared/ui/ChoiceChips';
import { money } from '@/shared/utils/money';
import { spacing } from '@/shared/theme/tokens';

import { SettingsSection } from './SettingsSection';

/** Fixed sample so the preview clearly shows day/month order and 12/24 h (9 Mar 2026, 16:45 UTC). */
const SAMPLE_INSTANT = '2026-03-09T16:45:00.000Z';
const SAMPLE_PRICE = money(12345650); // ₹1,23,456.50
const SAMPLE_LENGTH_CM = 96;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      {children}
    </View>
  );
}

export function RegionalSettings() {
  const { t } = useTranslation();
  const prefs = usePreferences();
  const update = usePreferencesStore(state => state.update);
  const resetToDeviceDefaults = usePreferencesStore(state => state.resetToDeviceDefaults);
  const format = useFormatters();

  return (
    <SettingsSection title={t('settings.region.title')} testID="regional-settings">
      <Row label={t('settings.region.preview')}>
        <AppText testID="pref-preview">
          {t('settings.region.previewLine', {
            price: format.money(SAMPLE_PRICE),
            date: format.date(SAMPLE_INSTANT),
            time: format.time(SAMPLE_INSTANT),
            size: format.size('10', 'womensDress'),
            length: format.length(SAMPLE_LENGTH_CM),
          })}
        </AppText>
      </Row>
      <Row label={t('settings.region.language')}>
        <ChoiceChips
          label={t('settings.region.language')}
          choices={SUPPORTED_LANGUAGES.map(value => ({
            value,
            label: t(`settings.region.languages.${value}`),
          }))}
          value={prefs.language}
          onChange={language => update({ language })}
          testID="pref-language"
        />
      </Row>
      <Row label={t('settings.region.currency')}>
        <ChoiceChips
          label={t('settings.region.currency')}
          choices={[{ value: 'INR' as const, label: t('settings.region.currencies.INR') }]}
          value={prefs.currency}
          onChange={currency => update({ currency })}
          testID="pref-currency"
        />
      </Row>
      <Row label={t('settings.region.timeZone')}>
        <ChoiceChips
          label={t('settings.region.timeZone')}
          choices={[
            {
              value: 'device',
              label: t('settings.region.timeZoneDevice', { zone: deviceTimeZone() }),
            },
            ...COMMON_TIME_ZONES.map(zone => ({ value: zone, label: zone })),
          ]}
          value={prefs.timeZone}
          onChange={timeZone => update({ timeZone })}
          testID="pref-timezone"
        />
      </Row>
      <Row label={t('settings.region.dateFormat')}>
        <ChoiceChips
          label={t('settings.region.dateFormat')}
          choices={DATE_FORMATS.map(pattern => ({
            value: pattern,
            label: format.date(SAMPLE_INSTANT, pattern),
          }))}
          value={prefs.dateFormat}
          onChange={dateFormat => update({ dateFormat })}
          testID="pref-date-format"
        />
      </Row>
      <Row label={t('settings.region.timeFormat')}>
        <ChoiceChips
          label={t('settings.region.timeFormat')}
          choices={TIME_FORMATS.map(value => ({
            value,
            label: t(`settings.region.timeFormats.${value}`),
          }))}
          value={prefs.timeFormat}
          onChange={timeFormat => update({ timeFormat })}
          testID="pref-time-format"
        />
      </Row>
      <Row label={t('settings.region.firstDayOfWeek')}>
        <ChoiceChips
          label={t('settings.region.firstDayOfWeek')}
          choices={WEEK_STARTS.map(value => ({
            value,
            label: t(`settings.region.weekdays.${value}`),
          }))}
          value={prefs.firstDayOfWeek}
          onChange={firstDayOfWeek => update({ firstDayOfWeek })}
          testID="pref-week-start"
        />
      </Row>
      <Row label={t('settings.region.sizeSystem')}>
        <ChoiceChips
          label={t('settings.region.sizeSystem')}
          choices={SIZE_SYSTEMS.map(value => ({ value, label: value }))}
          value={prefs.sizeSystem}
          onChange={sizeSystem => update({ sizeSystem })}
          testID="pref-size-system"
        />
      </Row>
      <Row label={t('settings.region.measurementUnit')}>
        <ChoiceChips
          label={t('settings.region.measurementUnit')}
          choices={MEASUREMENT_UNITS.map(value => ({
            value,
            label: t(`settings.region.units.${value}`),
          }))}
          value={prefs.measurementUnit}
          onChange={measurementUnit => update({ measurementUnit })}
          testID="pref-units"
        />
      </Row>

      <Button
        title={t('settings.region.reset')}
        variant="secondary"
        onPress={resetToDeviceDefaults}
        testID="pref-reset"
      />
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs },
});
