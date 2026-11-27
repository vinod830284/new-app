import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Rect, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/shared/theme/useTheme';

/**
 * The colour field behind every screen: the theme background with three soft radial glows
 * (`ambient1..3` from the theme / app config). It gives the glass surfaces something to refract,
 * which is what makes them read as glass instead of plain white boxes. Decorative: hidden from
 * screen readers and never receives touches.
 */
export const AmbientBackground = memo(function AmbientBackgroundView() {
  const { colors, dark } = useTheme();
  const strength = dark ? 0.75 : 0.85;
  const glows = [
    { id: 'a1', color: colors.ambient1, cx: '8%', cy: '6%', r: '70%' },
    { id: 'a2', color: colors.ambient2, cx: '100%', cy: '38%', r: '65%' },
    { id: 'a3', color: colors.ambient3, cx: '15%', cy: '96%', r: '75%' },
  ];
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%">
        <Defs>
          {glows.map(g => (
            <RadialGradient key={g.id} id={g.id} cx={g.cx} cy={g.cy} r={g.r} fx={g.cx} fy={g.cy}>
              <Stop offset="0" stopColor={g.color} stopOpacity={strength} />
              <Stop offset="0.55" stopColor={g.color} stopOpacity={strength * 0.35} />
              <Stop offset="1" stopColor={g.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map(g => (
          <Rect key={g.id} x="0" y="0" width="100%" height="100%" fill={`url(#${g.id})`} />
        ))}
      </Svg>
    </View>
  );
});
