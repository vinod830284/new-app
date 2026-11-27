import React from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { toUserMessage } from '@/core/errors/userMessage';
import { useKillSwitch } from '@/core/remoteConfig/useRemoteConfig';
import { AppText } from '@/shared/ui/AppText';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { formatPrice } from '@/shared/utils/format';
import { radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { useProduct } from '../hooks/productQueries';

interface Props {
  productId: number;
}

export function ProductDetailScreen({ productId }: Props) {
  const disabled = useKillSwitch('productDetail');
  if (disabled) {
    // Kill switch: backend can disable this screen without shipping a new binary.
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        <EmptyState
          title="Temporarily unavailable"
          message="Product details are unavailable right now. Please try again later."
        />
      </Screen>
    );
  }
  return <ProductDetailContent productId={productId} />;
}

function ProductDetailContent({ productId }: Props) {
  const { colors } = useTheme();
  const { data: product, error, isPending, isError, refetch } = useProduct(productId);
  const retry = () => {
    refetch().catch(() => undefined);
  };

  if (isPending) {
    return <LoadingState />;
  }
  if (isError) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        <ErrorState message={toUserMessage(error)} onRetry={retry} />
      </Screen>
    );
  }

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} testID="product-detail">
        <Image
          source={{ uri: product.imageUrl }}
          style={[styles.image, { backgroundColor: colors.surfaceAlt }]}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <View style={styles.header}>
          <AppText variant="title" accessibilityRole="header">
            {product.title}
          </AppText>
          <AppText variant="subtitle" tone="primary">
            {formatPrice(product.price)}
          </AppText>
          <AppText variant="caption" tone="muted">
            {[
              product.brand,
              product.category,
              `★ ${product.rating.toFixed(1)}`,
              `${product.stock} in stock`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
        <AppText>{product.description}</AppText>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  image: { width: '100%', aspectRatio: 1, borderRadius: radius.lg },
  header: { gap: spacing.xs },
});
