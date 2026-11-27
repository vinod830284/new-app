import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { analytics } from '@/core/analytics/analytics';
import { toUserMessage } from '@/core/errors/userMessage';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { layout, radius, spacing } from '@/shared/theme/tokens';
import { useFrosted } from '@/shared/theme/useFrosted';
import { useTheme } from '@/shared/theme/useTheme';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { ErrorState } from '@/shared/ui/ErrorState';
import { Icon } from '@/shared/ui/Icon';
import { IconButton } from '@/shared/ui/IconButton';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { TextField } from '@/shared/ui/TextField';

import { DidYouMean } from '../components/DidYouMean';
import { MIN_SUGGEST_LENGTH, useSearchSuggestions } from '../hooks/catalogQueries';
import { useRecentSearches } from '../model/recentSearches';
import type { ShopIntent } from '../model/shopFilters';

interface Props {
  onBack: () => void;
  onOpenProduct: (productId: string) => void;
  /** Show a search / category / brand on the shop list (the route adapter navigates there). */
  onApply: (intent: ShopIntent) => void;
}

export const SUGGEST_DEBOUNCE_MS = 250;

/**
 * Search: type-ahead suggestions (products, categories, brands; debounced), recent searches on this
 * device, "did you mean". Submitting runs the search on the shop list.
 */
export function SearchScreen({ onBack, onOpenProduct, onApply }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const frosted = useFrosted();
  const [text, setText] = useState('');
  const typed = text.trim();
  const debounced = useDebouncedValue(typed, SUGGEST_DEBOUNCE_MS);
  const suggestions = useSearchSuggestions(debounced);
  const { searches, add, remove, clear } = useRecentSearches();

  const submit = useCallback(
    (query: string) => {
      const value = query.trim();
      if (!value) return;
      add(value);
      analytics.track('search_submitted', {});
      onApply({ kind: 'search', search: value });
    },
    [add, onApply],
  );

  const settled = debounced === typed && typed.length >= MIN_SUGGEST_LENGTH;
  const data = suggestions.data;
  const hasAny = !!data && (data.products.length || data.categories.length || data.brands.length);

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader
        variant="compact"
        title={t('search.title')}
        onBack={onBack}
        backLabel={t('common.back')}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // Suggestions below the keyboard stay reachable (iOS adds the keyboard height as a bottom inset).
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
        testID="search-screen"
      >
        <TextField
          label={t('search.inputLabel')}
          placeholder={t('shop.searchPlaceholder')}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => submit(text)}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          maxLength={100}
          clearButtonMode="while-editing"
          autoFocus
          testID="search-input"
        />

        {typed.length < MIN_SUGGEST_LENGTH ? (
          searches.length ? (
            <View style={styles.section} testID="search-recent">
              <View style={styles.sectionHead}>
                <AppText variant="subtitle" accessibilityRole="header">
                  {t('search.recentTitle')}
                </AppText>
                <Pressable
                  onPress={clear}
                  accessibilityRole="button"
                  accessibilityLabel={t('search.clearRecent')}
                  style={styles.clearAll}
                  testID="search-recent-clear"
                >
                  <AppText variant="label">{t('search.clearRecent')}</AppText>
                </Pressable>
              </View>
              {searches.map((query, index) => (
                <View key={query} style={styles.recentRow}>
                  <Pressable
                    onPress={() => submit(query)}
                    accessibilityRole="button"
                    accessibilityLabel={t('search.recentA11y', { query })}
                    style={styles.recentMain}
                    testID={`search-recent-${index}`}
                  >
                    <Icon name="search" color={colors.textMuted} size={18} />
                    <AppText numberOfLines={1} style={styles.flex}>
                      {query}
                    </AppText>
                  </Pressable>
                  <IconButton
                    icon="close"
                    label={t('search.removeRecent', { query })}
                    onPress={() => remove(query)}
                    testID={`search-recent-remove-${index}`}
                  />
                </View>
              ))}
            </View>
          ) : (
            <AppText tone="muted" testID="search-hint">
              {t('search.hint')}
            </AppText>
          )
        ) : (
          <View style={styles.section}>
            <Row
              icon="search"
              label={t('search.searchFor', { query: typed })}
              onPress={() => submit(typed)}
              testID="search-submit-row"
            />
            {suggestions.isError && !data ? (
              <ErrorState
                title={t('common.somethingWentWrong')}
                message={toUserMessage(suggestions.error)}
                retryLabel={t('common.tryAgain')}
                onRetry={() => {
                  suggestions.refetch().catch(() => undefined);
                }}
              />
            ) : !data || !settled ? (
              <LoadingState label={t('common.loading')} />
            ) : (
              <>
                {data.products.length ? (
                  <Group title={t('search.products')}>
                    {data.products.map(product => (
                      <Pressable
                        key={product.id}
                        onPress={() => {
                          analytics.track('search_suggestion_opened', { kind: 'product' });
                          onOpenProduct(product.id);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={t('search.productA11y', { title: product.title })}
                        style={[styles.productRow, frosted]}
                        testID={`search-suggest-product-${product.id}`}
                      >
                        {product.thumbnailUrl ? (
                          <Image
                            source={{ uri: product.thumbnailUrl }}
                            style={[styles.thumb, { backgroundColor: colors.surface }]}
                            accessibilityIgnoresInvertColors
                          />
                        ) : (
                          <View style={[styles.thumb, { backgroundColor: colors.surface }]} />
                        )}
                        <AppText numberOfLines={2} style={styles.flex}>
                          {product.title}
                        </AppText>
                      </Pressable>
                    ))}
                  </Group>
                ) : null}
                {data.categories.length ? (
                  <Group title={t('search.categories')}>
                    {data.categories.map(category => (
                      <Row
                        key={category.id}
                        icon="grid"
                        label={category.name}
                        accessibilityLabel={t('search.categoryA11y', { name: category.name })}
                        onPress={() => {
                          analytics.track('search_suggestion_opened', { kind: 'category' });
                          onApply({ kind: 'category', categoryId: category.id });
                        }}
                        testID={`search-suggest-category-${category.id}`}
                      />
                    ))}
                  </Group>
                ) : null}
                {data.brands.length ? (
                  <Group title={t('search.brands')}>
                    {data.brands.map(brand => (
                      <Row
                        key={brand.id}
                        icon="tag"
                        label={brand.name}
                        accessibilityLabel={t('search.brandA11y', { name: brand.name })}
                        onPress={() => {
                          analytics.track('search_suggestion_opened', { kind: 'brand' });
                          onApply({ kind: 'brand', brandId: brand.id });
                        }}
                        testID={`search-suggest-brand-${brand.id}`}
                      />
                    ))}
                  </Group>
                ) : null}
                {!hasAny ? (
                  <View style={styles.section} testID="search-no-suggestions">
                    <AppText tone="muted">{t('search.noSuggestions', { query: typed })}</AppText>
                    {data.didYouMean ? (
                      <DidYouMean
                        word={data.didYouMean}
                        onPress={() => {
                          analytics.track('search_suggestion_opened', { kind: 'did_you_mean' });
                          submit(data.didYouMean ?? '');
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}
              </>
            )}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="label" tone="muted" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Row({
  icon,
  label,
  accessibilityLabel,
  onPress,
  testID,
}: {
  icon: 'search' | 'grid' | 'tag';
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={styles.row}
      testID={testID}
    >
      <Icon name={icon} color={colors.textMuted} size={18} />
      <AppText numberOfLines={1} style={styles.flex}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.gutter, gap: spacing.lg },
  flex: { flex: 1 },
  section: { gap: spacing.md },
  clearAll: { minHeight: 44, justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  group: { gap: spacing.sm },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  recentRow: { flexDirection: 'row', alignItems: 'center' },
  recentMain: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumb: { width: 48, height: 64, borderRadius: radius.sm },
});
