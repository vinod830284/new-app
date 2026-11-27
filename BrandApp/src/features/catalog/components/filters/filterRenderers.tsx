import React, { type ComponentType } from 'react';

import type { FilterConfig } from '@/core/remoteConfig/remoteConfig.schema';
import { useFormatters } from '@/core/format/useFormatters';
import { AppText } from '@/shared/ui/AppText';
import { ChoiceChips } from '@/shared/ui/ChoiceChips';
import { ThemedSwitch } from '@/shared/ui/ThemedSwitch';
import { spacing } from '@/shared/theme/tokens';
import { StyleSheet, View } from 'react-native';
import { ToggleChips } from '@/shared/ui/ToggleChips';
import { money } from '@/shared/utils/money';
import { useTranslation } from 'react-i18next';

import { facetValues, type MultiField, type ShopFilterState } from '../../model/shopFilters';
import { sizeChartFor } from '../../model/sizeOrder';
import type { CatalogFacets } from '../../model/types';
import { SwatchPicker } from '@/shared/ui/SwatchPicker';

/**
 * Filter renderers by TYPE. The app config lists which filters appear, in which order, with which
 * label (`listing.filters`). Adding a filter of an existing type over an existing field is a config
 * change; a new type is one renderer here; a new field is one query parameter in the repository.
 */
export interface FilterRendererProps<F extends FilterConfig = FilterConfig> {
  definition: F;
  label: string;
  facets: CatalogFacets;
  state: ShopFilterState;
  onChange: (patch: Partial<ShopFilterState>) => void;
  swatches: Record<string, string>;
}

function facetCounts(facets: CatalogFacets, field: MultiField): Map<string, number> {
  const entries =
    field === 'brands'
      ? facets.brands.map(b => [b.id, b.count] as const)
      : facets[field].map(f => [f.value, f.count] as const);
  return new Map(entries);
}

function MultiFilter({ definition, label, facets, state, onChange }: FilterRendererProps) {
  const format = useFormatters();
  const { t } = useTranslation();
  if (definition.type !== 'multi') return null;
  const field = definition.field;
  const counts = facetCounts(facets, field);
  const choices = facetValues(facets, field).map(value => {
    const name =
      field === 'sizes'
        ? format.size(value, sizeChartFor(value))
        : field === 'brands'
        ? facets.brands.find(b => b.id === value)?.name ?? value
        : value;
    const count = counts.get(value) ?? 0;
    return {
      value,
      label: t('shop.chipCount', { label: name, count }),
      accessibilityLabel: t('shop.chipCountA11y', { label: name, count }),
    };
  });
  if (!choices.length) return null;
  return (
    <ToggleChips
      label={label}
      choices={choices}
      selected={state.multi[field] ?? []}
      onChange={selected => onChange({ multi: { ...state.multi, [field]: selected } })}
      testID={`filter-${definition.id}`}
    />
  );
}

function SwatchFilter({
  definition,
  label,
  facets,
  state,
  onChange,
  swatches,
}: FilterRendererProps) {
  const { t } = useTranslation();
  if (definition.type !== 'swatch' || !facets.colours.length) return null;
  return (
    <SwatchPicker
      label={label}
      options={facets.colours.map(({ value: colour, count }) => ({
        value: colour,
        label: colour,
        color: swatches[colour],
        caption: t('shop.chipCount', { label: colour, count }),
        accessibilityLabel: t('shop.chipCountA11y', { label: colour, count }),
      }))}
      selected={state.multi.colours ?? []}
      onChange={colours => onChange({ multi: { ...state.multi, colours } })}
      testID={`filter-${definition.id}`}
    />
  );
}

const ANY = 'any';

function BucketFilter({ definition, label, state, onChange }: FilterRendererProps) {
  const { t } = useTranslation();
  const format = useFormatters();
  if (definition.type !== 'buckets') return null;
  // Bounds are inclusive paise (e.g. 99_999); labels show the round amount.
  const whole = (minor: number) => format.money(money(minor, 'INR'), { wholeUnits: true });
  const labelFor = (min?: number, max?: number) =>
    min === undefined && max !== undefined
      ? t('shop.price.under', { max: whole(max + 1) })
      : min !== undefined && max === undefined
      ? t('shop.price.over', { min: whole(min) })
      : t('shop.price.between', { min: whole(min ?? 0), max: whole((max ?? 0) + 1) });
  return (
    <ChoiceChips
      label={label}
      choices={[
        { value: ANY, label: t('shop.price.any') },
        ...definition.buckets.map(b => ({ value: b.id, label: labelFor(b.minMinor, b.maxMinor) })),
      ]}
      value={state.priceBucket ?? ANY}
      onChange={value => onChange({ priceBucket: value === ANY ? undefined : value })}
      testID={`filter-${definition.id}`}
    />
  );
}

/** "4★ & above" chips, one choice (or none). Options and counts come from the facets. */
function RatingFilter({ definition, label, facets, state, onChange }: FilterRendererProps) {
  const { t } = useTranslation();
  if (definition.type !== 'rating' || !facets.ratings.length) return null;
  const options = [...facets.ratings].sort((a, b) => b.minRating - a.minRating);
  return (
    <ChoiceChips
      label={label}
      choices={[
        { value: ANY, label: t('shop.ratingAny') },
        ...options.map(o => {
          const name = t('shop.ratingAtLeast', { stars: o.minRating });
          return {
            value: String(o.minRating),
            label: t('shop.chipCount', { label: name, count: o.count }),
            accessibilityLabel: t('shop.chipCountA11y', { label: name, count: o.count }),
          };
        }),
      ]}
      value={state.minRating ? String(state.minRating) : ANY}
      onChange={value => onChange({ minRating: value === ANY ? undefined : Number(value) })}
      testID={`filter-${definition.id}`}
    />
  );
}

/** "In stock only" switch with the number of products it leaves. */
function ToggleFilter({ definition, label, facets, state, onChange }: FilterRendererProps) {
  const { t } = useTranslation();
  if (definition.type !== 'toggle') return null;
  const text = t('shop.chipCount', { label, count: facets.inStockCount });
  return (
    <View style={styles.toggleRow}>
      <AppText style={styles.toggleText}>{text}</AppText>
      <ThemedSwitch
        value={state.inStockOnly === true}
        onValueChange={on => onChange({ inStockOnly: on ? true : undefined })}
        accessibilityRole="switch"
        accessibilityLabel={t('shop.chipCountA11y', { label, count: facets.inStockCount })}
        testID={`filter-${definition.id}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toggleText: { flex: 1, paddingRight: spacing.md },
});

export const FILTER_RENDERERS: Record<FilterConfig['type'], ComponentType<FilterRendererProps>> = {
  multi: MultiFilter,
  swatch: SwatchFilter,
  buckets: BucketFilter,
  rating: RatingFilter,
  toggle: ToggleFilter,
};
