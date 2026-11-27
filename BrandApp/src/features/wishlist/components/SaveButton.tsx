import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { createLogger } from '@/core/monitoring/logger';
import { GlassSurface } from '@/shared/ui/GlassSurface';
import { Icon } from '@/shared/ui/Icon';
import { layout, radius } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { useIsSaved, useToggleWishlist } from '../hooks/wishlistQueries';

const log = createLogger('wishlist');

interface Props {
  productId: string;
  /** `overlay`: on a product image (round background). `plain`: in a header or row. */
  variant?: 'plain' | 'overlay';
}

/** Heart toggle. Optimistic: flips immediately and rolls back if saving fails. */
export function SaveButton({ productId, variant = 'plain' }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const saved = useIsSaved(productId);
  const toggle = useToggleWishlist();
  return (
    <Pressable
      onPress={() =>
        toggle.mutate(
          { productId, save: !saved },
          { onError: error => log.warn('Wishlist update failed', { error: String(error) }) },
        )
      }
      accessibilityRole="button"
      accessibilityLabel={saved ? t('wishlist.remove') : t('wishlist.save')}
      accessibilityState={{ selected: saved }}
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID={`save-${productId}`}
    >
      {variant === 'overlay' ? (
        // A small glass disc so the heart reads on any photo.
        <GlassSurface effect="clear" tint={0.6} style={styles.overlay}>
          <Icon name={saved ? 'heartFilled' : 'heart'} color={colors.text} size={20} />
        </GlassSurface>
      ) : (
        <Icon name={saved ? 'heartFilled' : 'heart'} color={colors.text} size={20} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: layout.minTouch,
    minHeight: layout.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  overlay: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
