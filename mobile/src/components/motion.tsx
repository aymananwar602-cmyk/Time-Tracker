import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

/*
 * Motion for the app. Short, springy and never in the way. Every animation here follows the phone's
 * "reduce motion" setting: entrances fade without moving and loops stand still.
 */

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Entering and exiting animations run on phones only. In the browser preview Reanimated positions
 * entering views absolutely, so content that appears later would overlap them.
 */
const NATIVE = Platform.OS !== 'web';
export const onNative = <T,>(animation: T): T | undefined => (NATIVE ? animation : undefined);
const PRESS_SPRING = { damping: 18, stiffness: 420, mass: 0.6 };

interface ScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  /** How far the surface sinks while pressed. */
  depth?: number;
}

/** A Pressable that sinks a little under the finger and springs back. */
export function PressableScale({ style, depth = 0.965, onPressIn, onPressOut, disabled, ...props }: ScaleProps) {
  const still = useReducedMotion();
  const scale = useSharedValue(1);
  // Animated components take a plain style, not Pressable's style function, so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        setPressed(true);
        if (!still) scale.set(withSpring(depth, PRESS_SPRING));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        scale.set(withSpring(1, PRESS_SPRING));
        onPressOut?.(event);
      }}
      style={[typeof style === 'function' ? style({ pressed }) : style, animated]}
    />
  );
}

/** Cards slide up into place, one after another. */
export function Appear({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      style={style}
      entering={onNative(
        FadeInDown.delay(Math.min(index, 8) * 55)
          .duration(420)
          .easing(Easing.out(Easing.cubic))
          .withInitialValues({ transform: [{ translateY: 14 }] })
          .reduceMotion(ReduceMotion.System),
      )}
    >
      {children}
    </Animated.View>
  );
}

/** Content that fades in and out as it comes and goes, such as notices. */
export function FadeSwap({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      style={style}
      entering={onNative(FadeIn.duration(220).reduceMotion(ReduceMotion.System))}
      exiting={onNative(FadeOut.duration(160).reduceMotion(ReduceMotion.System))}
    >
      {children}
    </Animated.View>
  );
}

/** A soft ring that breathes outward while something is running. */
export function PulseRing({ size, color, active }: { size: number; color: string; active: boolean }) {
  const still = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    if (active && !still) {
      progress.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
    } else {
      progress.set(withTiming(0, { duration: 200 }));
    }
  }, [active, still, progress]);
  const ring = useAnimatedStyle(() => ({
    opacity: active ? (still ? 0.25 : 0.38 * (1 - progress.get())) : 0,
    transform: [{ scale: 1 + progress.get() * 0.16 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color }, ring]}
    />
  );
}

/** A short pop, for example when a clock-in has been recorded. Changes whenever `trigger` changes. */
export function usePop(trigger: unknown) {
  const still = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (trigger === undefined || trigger === null || still) return;
    scale.set(withSequence(withTiming(1.06, { duration: 140, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 12, stiffness: 260 })));
  }, [trigger, still, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
}

/** A bar that grows to its width instead of jumping, for break and week meters. */
export function Meter({ ratio, color, track, height = 6 }: { ratio: number; color: string; track: string; height?: number }) {
  const still = useReducedMotion();
  const width = useSharedValue(0);
  const clamped = Math.min(Math.max(ratio, 0), 1);
  useEffect(() => {
    width.set(still ? clamped : withTiming(clamped, { duration: 650, easing: Easing.out(Easing.cubic) }));
  }, [clamped, still, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));
  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: track }}
    >
      <Animated.View style={[{ height: '100%', borderRadius: height / 2, backgroundColor: color }, fill]} />
    </Animated.View>
  );
}
