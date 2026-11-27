import React from 'react';
import { StyleSheet } from 'react-native';

import { radius, spacing } from '@/shared/theme/tokens';

import { GlassSurface, type GlassSurfaceProps } from './GlassSurface';

/** The standard content card: a rounded glass surface with comfortable padding. */
export function GlassCard({ style, ...rest }: GlassSurfaceProps) {
  return <GlassSurface style={[styles.card, style]} {...rest} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm, overflow: 'hidden' },
});
