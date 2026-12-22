import { Check, Circle, PencilLine, Play, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import type { TimeEntry } from '@/lib/types';
import { Text } from './Text';

export function StatusBadge({ entry }: { entry: TimeEntry }) {
  const theme = useTheme();
  const { label, icon: Icon, ink, fill } = (
    entry.clockOut
      ? {
          pending: { label: 'Pending', icon: Circle, ink: 'warn', fill: theme.warnFill },
          approved: { label: 'Approved', icon: Check, ink: 'good', fill: theme.goodFill },
          corrected: { label: 'Corrected', icon: PencilLine, ink: 'soft', fill: theme.well },
        }[entry.status]
      : { label: 'Working', icon: Play, ink: 'good', fill: theme.goodFill }
  ) as { label: string; icon: LucideIcon; ink: 'warn' | 'good' | 'soft'; fill: string };
  return (
    <View style={[styles.badge, { backgroundColor: fill }]}>
      <Icon size={11} color={theme[ink]} strokeWidth={3} />
      <Text variant="label" color={ink} style={{ fontSize: 12.5, lineHeight: 17 }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 3 },
});
