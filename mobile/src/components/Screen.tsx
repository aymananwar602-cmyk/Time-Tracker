import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';
import { TAB_BAR_SPACE } from './TabBar';

export function Screen({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  return (
    <View style={{ flex: 1, backgroundColor: theme.canvas }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="top" cx="0.8" cy="0" r="0.75">
              <Stop offset="0" stopColor={theme.glow} stopOpacity={1} />
              <Stop offset="1" stopColor={theme.glow} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="bottom" cx="0" cy="1" r="0.6">
              <Stop offset="0" stopColor={theme.glow} stopOpacity={0.55} />
              <Stop offset="1" stopColor={theme.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#top)" />
          <Rect width={width} height={height} fill="url(#bottom)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

/** Padding for scrolling screens, clear of the status bar and the floating tab bar. */
export function useScreenPadding() {
  const { top, bottom } = useSafeAreaInsets();
  return { paddingTop: top + 16, paddingBottom: Math.max(bottom, 12) + TAB_BAR_SPACE, paddingHorizontal: 20 };
}
