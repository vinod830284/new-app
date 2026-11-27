import React, { type ReactNode } from 'react';
import { type ViewProps } from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { GlassCard } from '@/shared/ui/GlassCard';

interface Props extends Pick<ViewProps, 'testID'> {
  title?: string;
  children: ReactNode;
}

/** Card used for each group of settings. */
export function SettingsSection({ title, children, testID }: Props) {
  return (
    <GlassCard testID={testID}>
      {title ? (
        <AppText variant="subtitle" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      {children}
    </GlassCard>
  );
}
