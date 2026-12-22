import { CalendarOff, MapPin } from 'lucide-react-native';
import { useMemo } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { LoadError, Message } from '@/components/Message';
import { Panel } from '@/components/Panel';
import { Screen, useScreenPadding } from '@/components/Screen';
import { SkeletonList } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Appear } from '@/components/motion';
import { useMyShifts, useRefresh } from '@/lib/queries';
import { useTheme } from '@/lib/theme';
import { addDays, dateOf, duration, formatDate, timeOf, weekStart, weekTitle } from '@/lib/time';
import type { Shift } from '@/lib/types';

export default function ShiftsScreen() {
  const theme = useTheme();
  const padding = useScreenPadding();
  const { data, error, refetch } = useMyShifts();
  const refresh = useRefresh(refetch);
  const today = dateOf(Date.now());

  const sections = useMemo(() => {
    const weeks = new Map<string, Shift[]>();
    for (const shift of data ?? []) {
      const start = weekStart(shift.workDate);
      weeks.set(start, [...(weeks.get(start) ?? []), shift]);
    }
    return [...weeks].map(([start, items]) => ({
      title: weekTitle(start, today),
      minutes: items.reduce((sum, shift) => sum + (shift.cancelledAt ? 0 : shift.plannedMinutes), 0),
      data: items,
    }));
  }, [data, today]);

  return (
    <Screen>
      <SectionList
        sections={sections}
        keyExtractor={(shift) => shift.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.content, padding]}
        refreshControl={<RefreshControl {...refresh} tintColor={theme.accent} colors={[theme.track]} progressViewOffset={padding.paddingTop} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 6 }}>
            <Text variant="title">Shifts</Text>
            <Text color="soft">Planned for the next four weeks</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={{ marginTop: 16 }}>
            {error && !data ? (
              <Panel>
                <LoadError error={error} retry={() => void refetch()} />
              </Panel>
            ) : !data ? (
              <SkeletonList rows={5} height={78} />
            ) : (
              <Panel>
                <Message icon={CalendarOff} title="No shifts planned" text="New shifts show up here as soon as your manager plans them." />
              </Panel>
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.header}>
            <Text variant="heading">{section.title}</Text>
            <Text variant="label" color="soft">
              {duration(section.minutes)}
            </Text>
          </View>
        )}
        renderItem={({ item, index }) => (
          <Appear index={index}>
            <ShiftRow shift={item} today={today} />
          </Appear>
        )}
      />
    </Screen>
  );
}

function ShiftRow({ shift, today }: { shift: Shift; today: string }) {
  const theme = useTheme();
  const isToday = shift.workDate === today;
  const cancelled = shift.cancelledAt !== null;
  const day = isToday ? 'Today' : shift.workDate === addDays(today, 1) ? 'Tomorrow' : formatDate(shift.workDate, { weekday: 'long' });
  return (
    <Panel style={[styles.row, isToday && !cancelled && { borderColor: theme.accent }]}>
      <View style={[styles.date, { backgroundColor: isToday && !cancelled ? theme.action : theme.well }]}>
        <Text variant="number" style={{ color: isToday && !cancelled ? theme.onAction : theme.ink, fontSize: 21, lineHeight: 25 }}>
          {formatDate(shift.workDate, { day: 'numeric' })}
        </Text>
        <Text variant="small" style={{ color: isToday && !cancelled ? theme.onAction : theme.soft, fontSize: 12, lineHeight: 15 }}>
          {formatDate(shift.workDate, { month: 'short' })}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 1, opacity: cancelled ? 0.65 : 1 }}>
        <Text variant="label" color="soft">
          {day}
        </Text>
        <Text variant="heading" style={cancelled && { textDecorationLine: 'line-through' }}>
          {timeOf(shift.plannedStart)} – {timeOf(shift.plannedEnd)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <MapPin size={13} color={theme.accent} />
          <Text variant="small" color="soft" numberOfLines={1} style={{ flexShrink: 1 }}>
            {shift.location}
          </Text>
        </View>
      </View>
      <Text variant="label" color={cancelled ? 'bad' : 'soft'}>
        {cancelled ? 'Cancelled' : duration(shift.plannedMinutes)}
      </Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 20, marginBottom: 10, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingRight: 16, marginBottom: 10 },
  date: { width: 56, height: 60, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
