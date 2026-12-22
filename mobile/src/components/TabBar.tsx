import { BlurView } from 'expo-blur';
import type { Tabs } from 'expo-router';
import { CalendarDays, CircleUserRound, History, Timer, type LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { PressableScale } from './motion';
import { Text } from './Text';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Clock', icon: Timer },
  shifts: { label: 'Shifts', icon: CalendarDays },
  history: { label: 'History', icon: History },
  profile: { label: 'Profile', icon: CircleUserRound },
};

/** Space that scrolling screens keep free at the bottom, on top of the safe area. */
export const TAB_BAR_SPACE = 96;

export function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.position, { bottom: Math.max(bottom, 12) }]} pointerEvents="box-none">
      <View style={[styles.bar, { borderColor: theme.line, boxShadow: `0 16px 32px -12px rgba(5,9,18,${theme.dark ? 0.8 : 0.25})` }]}>
        {/* Android gets a solid fill: blurring live content there costs too many frames. */}
        {Platform.OS !== 'android' && <BlurView intensity={45} tint={theme.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'android' ? theme.raised : theme.bar }]} />
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const active = state.index === index;
          return (
            <PressableScale
              depth={0.92}
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!active && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={styles.tab}
            >
              <View style={[styles.icon, active && { backgroundColor: theme.goodFill }]}>
                <tab.icon size={21} color={active ? theme.good : theme.soft} strokeWidth={active ? 2.3 : 2} />
              </View>
              <Text variant="label" color={active ? 'ink' : 'soft'} style={styles.label}>
                {tab.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 460, borderRadius: 26, borderWidth: 1, overflow: 'hidden', paddingVertical: 8, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  icon: { width: 54, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12.5, lineHeight: 17 },
});
