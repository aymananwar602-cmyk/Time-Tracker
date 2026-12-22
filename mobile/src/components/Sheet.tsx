import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { onNative } from './motion';
import { Text } from './Text';

export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose(): void; children: ReactNode }) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    // The backdrop fades while the sheet itself slides up with a soft spring.
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.fill}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,13,24,0.62)' }]} />
        <Animated.View
          entering={onNative(SlideInDown.springify().damping(20).stiffness(190).reduceMotion(ReduceMotion.System))}
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: theme.raised, borderColor: theme.line, paddingBottom: Math.max(bottom, 12) + 14 }]}
        >
          <View style={[styles.grip, { backgroundColor: theme.line }]} />
          <Text variant="title" style={{ fontSize: 24, lineHeight: 30 }}>
            {title}
          </Text>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 24, paddingTop: 12, gap: 16 },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 6 },
});
