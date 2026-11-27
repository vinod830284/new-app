import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Image, Pressable, StyleSheet, View } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { useFormatters } from '@/core/format/useFormatters';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { ChoiceChips } from '@/shared/ui/ChoiceChips';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { IconButton } from '@/shared/ui/IconButton';
import { LoadingState } from '@/shared/ui/LoadingState';
import { useFloatingBarInset } from '@/shared/ui/FloatingBarInset';
import { Screen } from '@/shared/ui/Screen';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';

import { useSellerProducts } from '../hooks/sellerQueries';
import type { ProductStatus } from '../model/productForm';

interface Props {
  onAdd: () => void;
  onEdit: (productId: string) => void;
}

const ALL = 'all';
const STATUS_KEY = {
  draft: 'sellerProduct.status.draft',
  active: 'sellerProduct.status.active',
  archived: 'sellerProduct.status.archived',
} as const satisfies Record<ProductStatus, string>;

/** The seller's own products, any status. */
export function SellerProductsScreen({ onAdd, onEdit }: Props) {
  const { t } = useTranslation();
  const barInset = useFloatingBarInset();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const format = useFormatters();
  const [filter, setFilter] = useState<ProductStatus | typeof ALL>(ALL);
  const products = useSellerProducts(filter === ALL ? undefined : filter);

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader
        variant="large"
        title={t('sellerProduct.listTitle')}
        actions={
          <IconButton
            icon="plus"
            label={t('sellerProduct.add')}
            onPress={onAdd}
            testID="seller-products-add"
          />
        }
      />
      <View style={styles.filters}>
        <ChoiceChips
          label={t('sellerProduct.listTitle')}
          choices={[
            { value: ALL, label: t('sellerProduct.filterAll') },
            { value: 'active', label: t(STATUS_KEY.active) },
            { value: 'draft', label: t(STATUS_KEY.draft) },
            { value: 'archived', label: t(STATUS_KEY.archived) },
          ]}
          value={filter}
          onChange={setFilter}
          testID="seller-products-filter"
        />
      </View>
      <FlatList
        contentContainerStyle={{ paddingBottom: barInset + spacing.xxl }}
        testID="seller-products"
        data={products.data ?? []}
        keyExtractor={p => p.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onEdit(item.id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, frosted, pressed && styles.pressed]}
            testID={`seller-product-${item.id}`}
          >
            <View style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]}>
              {item.thumbnailUrl ? (
                <Image
                  source={{ uri: item.thumbnailUrl }}
                  style={StyleSheet.absoluteFill}
                  accessibilityIgnoresInvertColors
                />
              ) : null}
            </View>
            <View style={styles.body}>
              <AppText variant="label" tone={item.status === 'active' ? 'default' : 'muted'}>
                {t(STATUS_KEY[item.status])}
              </AppText>
              <AppText numberOfLines={2}>{item.title}</AppText>
              <AppText variant="price">{format.money(item.price)}</AppText>
              <AppText variant="caption" tone={item.unitsInStock === 0 ? 'danger' : 'muted'}>
                {t('sellerProduct.stockSummary', {
                  units: item.unitsInStock,
                  count: item.variantCount,
                })}
              </AppText>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          products.isPending ? (
            <LoadingState label={t('common.loading')} />
          ) : products.isError ? (
            <ErrorState
              title={t('common.somethingWentWrong')}
              message={toUserMessage(products.error)}
              retryLabel={t('common.tryAgain')}
              onRetry={() => {
                products.refetch().catch(() => undefined);
              }}
            />
          ) : (
            <EmptyState
              title={t('sellerProduct.emptyTitle')}
              message={t('sellerProduct.emptyMessage')}
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    marginHorizontal: layout.gutter,
    marginBottom: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.6 },
  thumb: { width: 64, height: 86, overflow: 'hidden', borderRadius: radius.sm },
  body: { flex: 1, gap: spacing.xxs },
});
