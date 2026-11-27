import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ListingConfig } from '@/core/remoteConfig/remoteConfig.schema';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Drawer } from '@/shared/ui/Drawer';
import { spacing } from '@/shared/theme/tokens';

import {
  activeFilterCount,
  CLEARED_REFINEMENTS,
  type ShopFilterState,
} from '../../model/shopFilters';
import type { CatalogFacets } from '../../model/types';
import { FILTER_RENDERERS } from './filterRenderers';

interface Props {
  visible: boolean;
  onClose: () => void;
  listing: ListingConfig;
  facets: CatalogFacets | undefined;
  state: ShopFilterState;
  onChange: (patch: Partial<ShopFilterState>) => void;
}

/** Every configured filter, in config order (sorting has its own sheet). Changes apply live; "Show results" closes. */
export function FilterDrawer({ visible, onClose, listing, facets, state, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const label = (key: string, fallback: string) => (i18n.exists(key) ? t(key as never) : fallback);
  const count = activeFilterCount(state);

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title={count ? t('shop.filtersCount', { count }) : t('shop.filters')}
      closeLabel={t('common.close')}
      testID="shop-filters"
      footer={
        <>
          <Button
            title={t('shop.clear')}
            variant="secondary"
            flex
            disabled={count === 0}
            onPress={() => onChange(CLEARED_REFINEMENTS)}
            testID="shop-filters-clear"
          />
          <Button
            title={t('shop.showResults')}
            flex
            onPress={onClose}
            testID="shop-filters-apply"
          />
        </>
      }
    >
      {facets
        ? listing.filters.map(definition => {
            const Renderer = FILTER_RENDERERS[definition.type];
            const title = label(definition.labelKey, definition.id);
            return (
              <View key={definition.id} style={styles.section}>
                {definition.type === 'toggle' ? null : <AppText variant="label">{title}</AppText>}
                <Renderer
                  definition={definition}
                  label={title}
                  facets={facets}
                  state={state}
                  onChange={onChange}
                  swatches={listing.colourSwatches}
                />
              </View>
            );
          })
        : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
});
