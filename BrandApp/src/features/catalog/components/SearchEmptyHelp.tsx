import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { layout, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';
import { AppText } from '@/shared/ui/AppText';

import { useCategories, useSearchSuggestions } from '../hooks/catalogQueries';
import { DidYouMean } from './DidYouMean';

interface Props {
  query: string;
  /** Search again with this text ("did you mean"). */
  onSearch: (query: string) => void;
  /** Leave the search and browse this category. */
  onOpenCategory: (categoryId: string) => void;
}

/**
 * Under an empty search result: "Did you mean X?" (typo tolerant, from the suggestions) and category
 * circles to browse instead (the categories that matched the words, else all of them).
 */
export function SearchEmptyHelp({ query, onSearch, onOpenCategory }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const template = useAppConfig('home').categoryImage;
  const suggestions = useSearchSuggestions(query);
  const categories = useCategories();
  const related = suggestions.data?.categories.length
    ? suggestions.data.categories
    : (categories.data ?? []).map(c => ({ id: c.id, name: c.name }));
  const slugs = new Map((categories.data ?? []).map(c => [c.id, c.slug]));
  const didYouMean = suggestions.data?.didYouMean;
  return (
    <View style={styles.wrap} testID="search-empty-help">
      {didYouMean ? <DidYouMean word={didYouMean} onPress={() => onSearch(didYouMean)} /> : null}
      {related.length ? (
        <>
          <AppText variant="label" tone="muted" accessibilityRole="header">
            {t('search.related')}
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
          >
            {related.map(category => (
              <Pressable
                key={category.id}
                onPress={() => onOpenCategory(category.id)}
                accessibilityRole="button"
                accessibilityLabel={category.name}
                style={styles.item}
                testID={`search-related-category-${category.id}`}
              >
                <View
                  style={[
                    styles.circle,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <Image
                    source={{
                      uri: template.replace(
                        '{slug}',
                        encodeURIComponent(slugs.get(category.id) ?? category.id),
                      ),
                    }}
                    style={StyleSheet.absoluteFill}
                    accessibilityIgnoresInvertColors
                  />
                </View>
                <AppText variant="caption" numberOfLines={1} style={styles.label}>
                  {category.name}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

const CIRCLE = 64;

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingHorizontal: layout.gutter, paddingBottom: spacing.lg },
  strip: { gap: spacing.md },
  item: { width: CIRCLE + 8, alignItems: 'center', gap: spacing.xs },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: { textAlign: 'center' },
});
