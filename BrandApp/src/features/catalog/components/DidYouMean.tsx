import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/shared/ui/AppText';

/** The "Did you mean X?" row: tapping it searches for X. */
export function DidYouMean({ word, onPress }: { word: string; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('search.didYouMeanA11y', { word })}
      style={styles.target}
      testID="search-did-you-mean"
    >
      <AppText variant="subtitle">{t('search.didYouMean', { word })}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: 44, justifyContent: 'center' },
});
