import { ChevronDown, ChevronUp, History, MessageSquareText } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { StatusBadge } from '@/components/Badge';
import { LoadError, Message } from '@/components/Message';
import { Panel } from '@/components/Panel';
import { Screen, useScreenPadding } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { SkeletonList } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Appear, FadeSwap, Meter, PressableScale } from '@/components/motion';
import { useHistory, useRefresh } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { useTheme } from '@/lib/theme';
import { dateOf, duration, formatDate, timeOf, weekStart, weekTitle } from '@/lib/time';
import type { TimeEntry } from '@/lib/types';

interface Week {
  start: string;
  entries: TimeEntry[];
  worked: number;
  overtime: number;
}

const sum = (entries: TimeEntry[], key: 'workedMinutes' | 'overtimeMinutes') => entries.reduce((total, entry) => total + entry[key], 0);

export default function HistoryScreen() {
  const theme = useTheme();
  const padding = useScreenPadding();
  const { data, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useHistory();
  const refresh = useRefresh(refetch);
  const [view, setView] = useState<'day' | 'week'>('day');
  const today = dateOf(Date.now());

  const weeks = useMemo(() => {
    const groups = new Map<string, TimeEntry[]>();
    for (const entry of data?.pages.flatMap((page) => page.items) ?? []) {
      const start = weekStart(entry.workDate);
      groups.set(start, [...(groups.get(start) ?? []), entry]);
    }
    const result = [...groups].map(([start, entries]): Week => ({
      start,
      entries,
      worked: sum(entries, 'workedMinutes'),
      overtime: sum(entries, 'overtimeMinutes'),
    }));
    // The oldest week may still be incomplete. It appears once the next page has loaded.
    return hasNextPage && result.length > 1 ? result.slice(0, -1) : result;
  }, [data, hasNextPage]);

  return (
    <Screen>
      <FlatList
        data={weeks}
        keyExtractor={(week) => week.start}
        contentContainerStyle={[styles.content, padding]}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        refreshControl={<RefreshControl {...refresh} tintColor={theme.accent} colors={[theme.track]} progressViewOffset={padding.paddingTop} />}
        ListHeaderComponent={
          <View style={{ gap: 16 }}>
            <View>
              <Text variant="title">History</Text>
              <Text color="soft">Your hours, breaks and approvals</Text>
            </View>
            <Segmented<'day' | 'week'> value={view} onChange={setView} options={[{ value: 'day', label: 'By day' }, { value: 'week', label: 'By week' }]} />
          </View>
        }
        ListEmptyComponent={
          <View style={{ marginTop: 20 }}>
            {error && !data ? (
              <Panel>
                <LoadError error={error} retry={() => void refetch()} />
              </Panel>
            ) : !data ? (
              <SkeletonList rows={6} height={84} />
            ) : (
              <Panel>
                <Message icon={History} title="No hours yet" text="Clock in for the first time and your day shows up here." />
              </Panel>
            )}
          </View>
        }
        ListFooterComponent={isFetchingNextPage ? <ActivityIndicator color={theme.accent} style={{ marginTop: 20 }} /> : undefined}
        renderItem={({ item, index }) => (
          <Appear index={index} key={`${view}-${item.start}`}>
            {view === 'week' ? <WeekCard week={item} today={today} /> : <DayList week={item} today={today} />}
          </Appear>
        )}
      />
    </Screen>
  );
}

function DayList({ week, today }: { week: Week; today: string }) {
  return (
    <View>
      <View style={styles.header}>
        <Text variant="heading">{weekTitle(week.start, today)}</Text>
        <Text variant="label" color="soft">
          {duration(week.worked)}
          {week.overtime > 0 && <Text variant="label" color="warn">{`  +${duration(week.overtime)}`}</Text>}
        </Text>
      </View>
      {week.entries.map((entry) => (
        <EntryCard key={entry.id} entry={entry} />
      ))}
    </View>
  );
}

function EntryCard({ entry }: { entry: TimeEntry }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <PressableScale depth={0.985} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}>
      <Panel style={styles.card}>
        <View style={styles.between}>
          <Text variant="label" color="soft">
            {formatDate(entry.workDate, { weekday: 'long', day: 'numeric', month: 'short' })}
          </Text>
          <StatusBadge entry={entry} />
        </View>
        <View style={styles.between}>
          <Text variant="heading">
            {timeOf(entry.clockIn)} – {entry.clockOut ? timeOf(entry.clockOut) : 'now'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="strong">{duration(entry.workedMinutes)}</Text>
            {entry.overtimeMinutes > 0 && (
              <Text variant="label" color="warn">
                +{duration(entry.overtimeMinutes)}
              </Text>
            )}
            <Chevron size={17} color={theme.faint} />
          </View>
        </View>
        {open && (
          <FadeSwap>
          <View style={[styles.details, { borderColor: theme.line }]}>
            <Detail label="Planned" value={entry.plannedStart && entry.plannedEnd ? `${timeOf(entry.plannedStart)} – ${timeOf(entry.plannedEnd)}` : 'No shift'} />
            {entry.location && <Detail label="Location" value={entry.location} />}
            <Detail
              label="Breaks"
              value={
                entry.breaks.length > 0
                  ? entry.breaks.map(({ startAt, endAt }) => `${timeOf(startAt)} – ${endAt ? timeOf(endAt) : 'now'}`).join(', ')
                  : 'None'
              }
            />
            {entry.missingBreakMinutes > 0 && <Detail label="Taken off for missing break" value={duration(entry.missingBreakMinutes)} tone="warn" />}
            {entry.lateMinutes > 0 && <Detail label="Late" value={duration(entry.lateMinutes)} tone="bad" />}
            {entry.correctionNote && (
              <View style={[styles.note, { backgroundColor: theme.well }]}>
                <MessageSquareText size={16} color={theme.accent} style={{ marginTop: 2 }} />
                <Text variant="label" color="soft" style={{ flex: 1 }}>
                  {entry.correctionNote}
                </Text>
              </View>
            )}
          </View>
          </FadeSwap>
        )}
      </Panel>
    </PressableScale>
  );
}

function Detail({ label, value, tone = 'ink' }: { label: string; value: string; tone?: 'ink' | 'warn' | 'bad' }) {
  return (
    <View style={styles.between}>
      <Text variant="label" color="soft">
        {label}
      </Text>
      <Text variant="label" color={tone} style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

function WeekCard({ week, today }: { week: Week; today: string }) {
  const theme = useTheme();
  const { weeklyTargetHours } = useMe();
  const target = weeklyTargetHours * 60;
  const pending = week.entries.filter((entry) => entry.status === 'pending' && entry.clockOut).length;
  return (
    <Panel style={{ marginTop: 14, gap: 12 }}>
      <View style={styles.between}>
        <Text variant="heading">{weekTitle(week.start, today)}</Text>
        <Text variant="label" color={pending > 0 ? 'warn' : 'good'}>
          {pending > 0 ? `${pending} pending` : 'All checked'}
        </Text>
      </View>
      <View style={styles.between}>
        <Text variant="number">{duration(week.worked)}</Text>
        <Text variant="label" color="soft">
          of {weeklyTargetHours}h
        </Text>
      </View>
      <Meter ratio={target > 0 ? week.worked / target : 0} color={theme.worked} track={theme.well} height={8} />
      <View style={styles.between}>
        <Text variant="small" color="soft">
          {week.entries.length === 1 ? '1 entry' : `${week.entries.length} entries`}
        </Text>
        <Text variant="small" color={week.overtime > 0 ? 'warn' : 'soft'}>
          {week.overtime > 0 ? `${duration(week.overtime)} overtime` : 'No overtime'}
        </Text>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 22, marginBottom: 10, paddingHorizontal: 4 },
  card: { paddingVertical: 14, paddingHorizontal: 16, marginBottom: 10, gap: 6 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  details: { borderTopWidth: 1, marginTop: 8, paddingTop: 12, gap: 8 },
  note: { flexDirection: 'row', gap: 9, borderRadius: 12, padding: 12, marginTop: 2 },
  meter: { height: 8, borderRadius: 4, overflow: 'hidden' },
});
