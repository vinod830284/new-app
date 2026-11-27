import React from 'react';
import { Platform, Switch, type SwitchProps } from 'react-native';

import { withAlpha } from '@/shared/theme/color';
import { useTheme } from '@/shared/theme/useTheme';

/** Monochrome switch: the track uses the theme's primary (black / white), never the platform green. */
export function ThemedSwitch(props: SwitchProps) {
  const { colors } = useTheme();
  const offTrack = withAlpha(colors.textMuted, 0.35);
  return (
    <Switch
      trackColor={{ true: colors.primary, false: offTrack }}
      ios_backgroundColor={offTrack}
      thumbColor={
        Platform.OS === 'android' ? (props.value ? colors.onPrimary : colors.surface) : undefined
      }
      {...props}
    />
  );
}
