import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/lib/theme';

export function Skeleton({ height, width = '100%', radius = 22 }: { height: number; width?: DimensionValue; radius?: number }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!still) opacity.set(withRepeat(withTiming(0.45, { duration: 800 }), -1, true));
  }, [opacity, still]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: theme.panel }, pulse]} />;
}

export const SkeletonList = ({ rows, height }: { rows: number; height: number }) => (
  <View style={{ gap: 12 }} accessibilityLabel="Loading">
    {Array.from({ length: rows }, (_, index) => (
      <Skeleton key={index} height={height} />
    ))}
  </View>
);
