import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { useTheme } from '@/lib/theme';
import { hourOf } from '@/lib/time';

/** Longer spans would run over their own start on a 12-hour face. */
const MAX_HOURS = 11.8;

interface Props {
  size: number;
  planned: [number, number] | null;
  /** Time worked, as pieces between breaks. */
  worked: [number, number][];
  now: number;
  children?: ReactNode;
}

/** The working day on a clock face: the wide track is the plan, the bright line is the time worked. */
export function Dial({ size, planned, worked, now, children }: Props) {
  const theme = useTheme();
  const center = size / 2;
  const radius = center - 32;

  const point = (hour: number, distance: number) => {
    const angle = ((hour / 12) * 360 - 90) * (Math.PI / 180);
    return [center + distance * Math.cos(angle), center + distance * Math.sin(angle)] as const;
  };
  const arc = ([start, end]: [number, number]) => {
    const from = hourOf(start);
    const length = Math.min(Math.max((end - start) / 3_600_000, 0.02), MAX_HOURS);
    const [x1, y1] = point(from, radius);
    const [x2, y2] = point(from + length, radius);
    return `M${x1} ${y1}A${radius} ${radius} 0 ${length > 6 ? 1 : 0} 1 ${x2} ${y2}`;
  };

  // Work after the planned end is overtime and gets its own colour.
  const limit = planned?.[1] ?? Infinity;
  const regular = worked.flatMap(([start, end]): [number, number][] => (start < limit ? [[start, Math.min(end, limit)]] : []));
  const beyond = worked.flatMap(([start, end]): [number, number][] => (end > limit ? [[Math.max(start, limit), end]] : []));
  const [handX, handY] = point(hourOf(now), center - 4);

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {Array.from({ length: 60 }, (_, index) => {
          const major = index % 5 === 0;
          return (
            <Line
              key={index}
              x1={center}
              y1={3}
              x2={center}
              y2={major ? 12 : 8}
              stroke={theme.accent}
              strokeOpacity={major ? 0.85 : 0.35}
              strokeWidth={major ? 2 : 1.3}
              strokeLinecap="round"
              transform={`rotate(${index * 6} ${center} ${center})`}
            />
          );
        })}
        <Circle cx={center} cy={center} r={radius} stroke={theme.well} strokeWidth={24} fill="none" />
        <G fill="none" strokeLinecap="round">
          {planned && <Path d={arc(planned)} stroke={theme.track} strokeWidth={24} />}
          {regular.map((piece) => (
            <Path key={piece[0]} d={arc(piece)} stroke={theme.worked} strokeWidth={12} />
          ))}
          {beyond.map((piece) => (
            <Path key={piece[0]} d={arc(piece)} stroke={theme.over} strokeWidth={12} />
          ))}
        </G>
        <Circle cx={handX} cy={handY} r={4} fill={theme.ink} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
