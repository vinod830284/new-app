import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/shared/theme/useTheme';

import { AmbientBackground } from './AmbientBackground';

interface Props {
  children: ReactNode;
  /** Screens under a navigation header only need the bottom/side edges. */
  edges?: readonly Edge[];
}

/** Every screen's root: the ambient colour field (for the glass surfaces) + safe-area edges. */
export function Screen({ children, edges = ['top', 'bottom', 'left', 'right'] }: Props) {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AmbientBackground />
      <SafeAreaView edges={edges} style={styles.container}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
