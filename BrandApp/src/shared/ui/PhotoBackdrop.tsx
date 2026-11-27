import React from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';

interface Props {
  source: ImageSourcePropType;
  /** Darkening layer so white text on top stays readable (`onImage` tokens). */
  scrim: string;
}

/**
 * Full-screen decorative photo + scrim behind a screen's content (splash, sign-in). Hidden from
 * screen readers. The image sits in its own full-size box: an absolutely-filled <Image> directly in
 * a centring container rendered at its intrinsic size on iOS (found on the simulator).
 */
export function PhotoBackdrop({ source, scrim }: Props) {
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={source}
        style={styles.image}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: scrim }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
