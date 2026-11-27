import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { Drawer } from '@/shared/ui/Drawer';
import { Icon } from '@/shared/ui/Icon';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import type { ProductSort } from '../model/types';

export interface SortOption {
  id: ProductSort;
  label: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  options: readonly SortOption[];
  value: ProductSort;
  onChange: (sort: ProductSort) => void;
}

/**
 * Sort options in the same sheet style as the filter drawer. Choosing one applies it and closes the
 * sheet. "Relevance" is offered by the caller only while searching.
 */
export function SortSheet({ visible, onClose, options, value, onChange }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title={t('shop.sortSheetTitle')}
      closeLabel={t('common.close')}
      testID="shop-sort-sheet"
    >
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('shop.sortLabel')}
        style={styles.list}
      >
        {options.map(option => {
          const selected = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={option.label}
              onPress={() => {
                onChange(option.id);
                onClose();
              }}
              style={[
                styles.row,
                {
                  borderColor: selected ? colors.text : colors.border,
                  backgroundColor: selected ? colors.surfaceAlt : undefined,
                },
              ]}
              testID={`shop-sort-${option.id}`}
            >
              <AppText>{option.label}</AppText>
              {selected ? <Icon name="check" color={colors.text} size={20} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
