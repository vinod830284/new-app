import React from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * Line icons (24×24 paths, 1.7 stroke), with filled variants for active tabs and toggles. Same shapes as
 * the website's icon set, so both clients look identical. Decorative: the pressable around an icon
 * carries the accessibility label.
 */
const LINE: Record<string, string> = {
  home: 'M3.5 10.5 12 4l8.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-5v6H5A1.5 1.5 0 0 1 3.5 19z',
  heart:
    'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  bag: 'M5.5 8h13l-1 12.5h-11zM9 8V6.5a3 3 0 0 1 6 0V8',
  list: 'M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20.5 20.5 16 16',
  back: 'M15 5l-7 7 7 7',
  chevronRight: 'M9.5 5.5 16 12l-6.5 6.5',
  close: 'M6 6l12 12M18 6 6 18',
  filter: 'M4 6.5h16M7 12h10M10 17.5h4',
  sort: 'M8 19V5M4.5 8.5 8 5l3.5 3.5M16 5v14M12.5 15.5 16 19l3.5-3.5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  star: 'M12 3.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.4l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z',
  tag: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0zM8 8h.01',
  truck:
    'M3 6.5h10.5v9H3zM13.5 10h4l3 3v2.5h-7zM7 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
};

/** Filled variants (same outline, filled). */
const FILLED: Record<string, keyof typeof LINE> = {
  homeFilled: 'home',
  heartFilled: 'heart',
  userFilled: 'user',
  gridFilled: 'grid',
  bagFilled: 'bag',
  starFilled: 'star',
};

export type IconName =
  | 'home'
  | 'homeFilled'
  | 'heart'
  | 'heartFilled'
  | 'user'
  | 'userFilled'
  | 'grid'
  | 'gridFilled'
  | 'bag'
  | 'bagFilled'
  | 'list'
  | 'search'
  | 'back'
  | 'chevronRight'
  | 'close'
  | 'filter'
  | 'sort'
  | 'check'
  | 'plus'
  | 'star'
  | 'starFilled'
  | 'tag'
  | 'truck';

interface Props {
  name: IconName;
  color: string;
  size?: number;
  /** Line weight; the list icon uses a heavier stroke as its "active" state. */
  strokeWidth?: number;
  style?: ViewStyle;
}

export function Icon({ name, color, size = 22, strokeWidth = 1.7, style }: Props) {
  const filledBase = FILLED[name];
  const d = LINE[filledBase ?? name] ?? LINE.close!;
  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d={d}
          fill={filledBase ? color : 'none'}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
