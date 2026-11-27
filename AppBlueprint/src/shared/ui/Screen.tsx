import React, { type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/shared/theme/useTheme';

interface Props {
  children: ReactNode;
  /** Screens under a navigation header only need the bottom/side edges. */
  edges?: readonly Edge[];
}

export function Screen({ children, edges = ['top', 'bottom', 'left', 'right'] }: Props) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.container, { backgroundColor: colors.background }]}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
