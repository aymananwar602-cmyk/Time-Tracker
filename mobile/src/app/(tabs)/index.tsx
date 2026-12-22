import * as Haptics from 'expo-haptics';
import { Coffee, LogIn, MapPin, TriangleAlert } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Button } from '@/components/Button';
import { Dial } from '@/components/Dial';
import { LoadError, Notice } from '@/components/Message';
import { Panel } from '@/components/Panel';
import { Screen, useScreenPadding } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Skeleton } from '@/components/Skeleton';
import { Appear, FadeSwap, Meter, PressableScale, PulseRing, usePop } from '@/components/motion';
import Animated from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { breakAdvice, breakMs, runningBreak, workedMs, workPieces } from '@/lib/clock';
import { useClock, useClockAction, useRefresh } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { useTheme } from '@/lib/theme';
import { dateOf, duration, formatDate, hourOf, stopwatch, timeOf } from '@/lib/time';
import type { BreakRule, ClockState, Shift, TimeEntry } from '@/lib/types';
import { useNow } from '@/lib/use-now';

const greeting = (hour: number) => (hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

const feel = (type: Haptics.NotificationFeedbackType) => {
  if (Platform.OS !== 'web') void Haptics.notificationAsync(type);
};

export default function ClockScreen() {
  const theme = useTheme();
  const me = useMe();
  const padding = useScreenPadding();
  const { data, error, refetch } = useClock();
  const refresh = useRefresh(refetch);
  const now = useNow(data?.offset ?? 0, 15_000);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[styles.content, padding]}
        refreshControl={<RefreshControl {...refresh} tintColor={theme.accent} colors={[theme.track]} progressViewOffset={padding.paddingTop} />}
      >
        <View>
          <Text variant="title" numberOfLines={1} adjustsFontSizeToFit>
            {greeting(hourOf(now))}, {me.name.split(' ')[0]}
          </Text>
          <Text color="soft">{formatDate(dateOf(now), { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
        </View>
        {data ? (
          <Appear>
            <TimeClock state={data} offset={data.offset} />
          </Appear>
        ) : error ? (
          <Panel>
            <LoadError error={error} retry={() => void refetch()} />
          </Panel>
        ) : (
          <View style={{ gap: 16, alignItems: 'center' }} accessibilityLabel="Loading">
            <Skeleton height={300} width={300} radius={150} />
            <Skeleton height={52} radius={16} />
            <Skeleton height={150} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function TimeClock({ state, offset }: { state: ClockState; offset: number }) {
  const { width } = useWindowDimensions();
  const now = useNow(offset);
  const action = useClockAction();
  const [confirming, setConfirming] = useState(false);
  const [finished, setFinished] = useState<TimeEntry | null>(null);
  const [started, setStarted] = useState<string | null>(null);
  // A second tap before the screen has caught up would send the same action twice.
  const inFlight = useRef(false);

  const { openEntry: entry, todayShifts, todayEntries, breakRules } = state;
  // A night shift from yesterday stays on screen until it ends.
  const entries = entry && !todayEntries.some(({ id }) => id === entry.id) ? [entry] : todayEntries;
  const shift = plannedFor(entry, todayShifts, now);
  const pause = entry && runningBreak(entry);
  const size = Math.min(width - 40, 330);

  const run = (input: Parameters<typeof action.mutate>[0], done?: (result: unknown) => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFinished(null);
    setStarted(null);
    action.mutate(input, {
      onSuccess: (result) => {
        feel(Haptics.NotificationFeedbackType.Success);
        done?.(result);
      },
      onError: () => feel(Haptics.NotificationFeedbackType.Error),
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', paddingVertical: 6 }}>
        <Dial
          size={size}
          planned={shift && [Date.parse(shift.plannedStart), Date.parse(shift.plannedEnd)]}
          worked={entries.flatMap((item) => workPieces(item, now))}
          now={now}
        >
          <ClockButton
            size={size - 112}
            entry={entry}
            now={now}
            busy={action.isPending && ['clock-in', 'clock-out'].includes(action.variables.type)}
            onPress={() =>
              entry ? setConfirming(true) : run({ type: 'clock-in' }, (result) => setStarted((result as TimeEntry).clockIn))
            }
          />
        </Dial>
      </View>

      {action.error && (
        <FadeSwap key="error">
          <Notice text={action.error.message} />
        </FadeSwap>
      )}
      {started && entry && (
        <FadeSwap key="started">
          <Notice tone="good" text={`Clocked in at ${timeOf(started)}. Have a good shift.`} />
        </FadeSwap>
      )}
      {finished && (
        <FadeSwap key="finished">
        <Notice
          tone={finished.missingBreakMinutes > 0 ? 'warn' : 'good'}
          text={`Clocked out at ${timeOf(finished.clockOut!)} with ${duration(finished.workedMinutes)} worked.${
            finished.missingBreakMinutes > 0 ? ` ${duration(finished.missingBreakMinutes)} were taken off for the missing break.` : ''
          }`}
        />
        </FadeSwap>
      )}

      {entry && (
        <Appear index={1}>
        <BreakPanel
          entry={entry}
          rules={breakRules}
          now={now}
          busy={action.isPending}
          onToggle={() => run(pause ? { type: 'end-break', breakId: pause.id } : { type: 'start-break', entryId: entry.id })}
        />
        </Appear>
      )}

      <Appear index={2}>
        <PlannedAndActual shift={shift} entries={entries} now={now} />
      </Appear>
      {!entry && <RulesNote rules={breakRules} />}

      {entry && (
        <ClockOutSheet
          visible={confirming}
          entry={entry}
          rules={breakRules}
          now={now}
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            run({ type: 'clock-out' }, (result) => setFinished(result as TimeEntry));
          }}
        />
      )}
    </View>
  );
}

/** The shift of the running entry, or else the one that is on now or comes next. */
function plannedFor(entry: TimeEntry | null, shifts: Shift[], now: number): Pick<Shift, 'plannedStart' | 'plannedEnd' | 'location'> | null {
  if (entry?.plannedStart && entry.plannedEnd) {
    return { plannedStart: entry.plannedStart, plannedEnd: entry.plannedEnd, location: entry.location ?? '' };
  }
  if (entry) return null;
  return shifts.find((shift) => Date.parse(shift.plannedEnd) > now) ?? shifts.at(-1) ?? null;
}

function ClockButton({ size, entry, now, busy, onPress }: { size: number; entry: TimeEntry | null; now: number; busy: boolean; onPress(): void }) {
  const theme = useTheme();
  const paused = entry ? runningBreak(entry) !== null : false;
  const ink = entry ? theme.ink : theme.onAction;
  // A short pop whenever the state changes: clocked in, on a break, back at work, clocked out.
  const pop = usePop(`${entry?.id ?? 'out'}:${paused}`);
  return (
    <Animated.View style={[{ alignItems: 'center', justifyContent: 'center' }, pop]}>
    <PulseRing size={size + 18} color={paused ? theme.warn : theme.worked} active={Boolean(entry)} />
    <PressableScale
      depth={0.96}
      accessibilityRole="button"
      accessibilityLabel={entry ? `Clock out. ${duration(workedMs(entry, now) / 60_000)} worked` : 'Clock in'}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: entry ? theme.raised : theme.action,
          borderColor: entry ? theme.line : theme.action,
          boxShadow: `0 18px 36px -14px rgba(5,9,18,${theme.dark ? 0.75 : 0.3})`,
          opacity: pressed ? 0.94 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="large" color={ink} />
      ) : entry ? (
        <>
          <Text variant="label" color={paused ? 'warn' : 'soft'}>
            {paused ? 'On a break' : 'Working'}
          </Text>
          <Text variant="title" maxFontSizeMultiplier={1} accessibilityRole="timer" style={{ fontSize: size * 0.185, lineHeight: size * 0.24, letterSpacing: -0.5, opacity: paused ? 0.55 : 1 }}>
            {stopwatch(workedMs(entry, now))}
          </Text>
          <View style={[styles.pill, { backgroundColor: theme.action }]}>
            <Text variant="strong" maxFontSizeMultiplier={1.1} style={{ color: theme.onAction }}>
              Clock out
            </Text>
          </View>
        </>
      ) : (
        <>
          <LogIn size={38} color={ink} strokeWidth={2.2} />
          <Text variant="title" maxFontSizeMultiplier={1.1} style={{ color: ink, fontSize: 27, lineHeight: 34 }}>
            Clock in
          </Text>
        </>
      )}
    </PressableScale>
    </Animated.View>
  );
}

function BreakPanel({ entry, rules, now, busy, onToggle }: { entry: TimeEntry; rules: BreakRule[]; now: number; busy: boolean; onToggle(): void }) {
  const theme = useTheme();
  const pause = runningBreak(entry);
  const advice = breakAdvice(entry, rules, now);
  const alarmed = !pause && (advice.state === 'missing' || advice.state === 'soon');
  return (
    <Panel style={[{ gap: 14 }, pause && { backgroundColor: theme.warnFill }]}>
      <View style={styles.between}>
        <View style={{ flex: 1 }}>
          <Text variant="label" color="soft">
            {pause ? `Break since ${timeOf(pause.startAt)}` : 'Break today'}
          </Text>
          <Text variant="number" accessibilityRole="timer">
            {pause ? stopwatch(now - Date.parse(pause.startAt)) : duration(breakMs(entry, now) / 60_000)}
          </Text>
        </View>
        <Button look={pause ? 'primary' : 'quiet'} icon={Coffee} label={pause ? 'End break' : 'Start break'} busy={busy} onPress={onToggle} />
      </View>
      {advice.requiredMinutes > 0 && (
        <View style={{ gap: 9 }}>
          <Meter ratio={advice.takenMinutes / advice.requiredMinutes} color={alarmed ? theme.over : theme.worked} track={theme.well} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {alarmed && <TriangleAlert size={16} color={theme.warn} style={{ marginTop: 1 }} />}
            <Text variant="small" color={alarmed ? 'warn' : 'soft'} accessibilityLiveRegion="polite" style={{ flex: 1 }}>
              {advice.state === 'missing'
                ? `You have worked more than ${duration(advice.afterMinutes)}. Take ${duration(advice.requiredMinutes - advice.takenMinutes)} more, or the missing time is taken off your hours.`
                : advice.state === 'soon'
                  ? `Take ${duration(advice.requiredMinutes - advice.takenMinutes)} more before ${timeOf(advice.dueAt!)}. ${duration(advice.requiredMinutes)} are required after ${duration(advice.afterMinutes)} of work.`
                  : `${duration(advice.requiredMinutes)} required after ${duration(advice.afterMinutes)} of work.`}
            </Text>
          </View>
        </View>
      )}
    </Panel>
  );
}

function PlannedAndActual({ shift, entries, now }: { shift: ReturnType<typeof plannedFor>; entries: TimeEntry[]; now: number }) {
  const theme = useTheme();
  const first = entries[0];
  const last = entries.at(-1);
  const worked = entries.reduce((sum, entry) => sum + (entry.clockOut ? entry.workedMinutes : workedMs(entry, now) / 60_000), 0);
  const late = entries.reduce((sum, entry) => sum + entry.lateMinutes, 0);
  const overtime = entries.reduce((sum, entry) => sum + entry.overtimeMinutes, 0);
  return (
    <Panel style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" color="soft">
            Planned
          </Text>
          <Text variant="number" style={styles.range} numberOfLines={1} adjustsFontSizeToFit>
            {shift ? `${timeOf(shift.plannedStart)} – ${timeOf(shift.plannedEnd)}` : 'No shift'}
          </Text>
          <Text variant="small" color="faint">
            {shift ? `${duration((Date.parse(shift.plannedEnd) - Date.parse(shift.plannedStart)) / 60_000)} with breaks` : 'You can still clock in'}
          </Text>
        </View>
        <View style={{ width: 1, backgroundColor: theme.line, marginHorizontal: 16 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" color="soft">
            Actual
          </Text>
          <Text variant="number" style={styles.range} numberOfLines={1} adjustsFontSizeToFit>
            {first && last ? `${timeOf(first.clockIn)} – ${last.clockOut ? timeOf(last.clockOut) : 'now'}` : 'Not started'}
          </Text>
          <Text variant="small" color={late > 0 ? 'bad' : overtime > 0 ? 'warn' : 'faint'}>
            {!first
              ? 'Clock in to begin'
              : late > 0
                ? `${duration(worked)} worked, ${duration(late)} late`
                : overtime > 0
                  ? `${duration(worked)}, ${duration(overtime)} overtime`
                  : `${duration(worked)} worked`}
          </Text>
        </View>
      </View>
      {shift && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <MapPin size={15} color={theme.accent} />
          <Text variant="label" color="soft">
            {shift.location}
          </Text>
        </View>
      )}
    </Panel>
  );
}

function RulesNote({ rules }: { rules: BreakRule[] }) {
  if (rules.length === 0) return null;
  const list = rules.map((rule) => `${duration(rule.requiredBreakMinutes)} after ${duration(rule.minWorkMinutes)} of work`).join(', ');
  return (
    <Text variant="small" color="faint" style={{ textAlign: 'center' }}>
      Required breaks: {list}
    </Text>
  );
}

function ClockOutSheet({ visible, entry, rules, now, onClose, onConfirm }: { visible: boolean; entry: TimeEntry; rules: BreakRule[]; now: number; onClose(): void; onConfirm(): void }) {
  const theme = useTheme();
  const { deductedMinutes, requiredMinutes, takenMinutes, afterMinutes } = breakAdvice(entry, rules, now);
  const worked = Math.floor(workedMs(entry, now) / 60_000);
  const rows = [
    ['Clocked in', timeOf(entry.clockIn)],
    ['Break', duration(takenMinutes)],
    ...(deductedMinutes > 0 ? [['Missing break', `−${duration(deductedMinutes)}`]] : []),
    ['Counted hours', duration(worked - deductedMinutes)],
  ] as const;
  return (
    <Sheet visible={visible} title="Clock out now?" onClose={onClose}>
      <View>
        {rows.map(([label, value], index) => (
          <View key={label} style={[styles.between, { paddingVertical: 11, borderTopWidth: index > 0 ? 1 : 0, borderColor: theme.line }]}>
            <Text color="soft">{label}</Text>
            <Text variant="strong">{value}</Text>
          </View>
        ))}
      </View>
      {deductedMinutes > 0 && (
        <Notice
          tone="warn"
          text={`${duration(requiredMinutes)} of break are required after ${duration(afterMinutes)} of work. You can also take the rest of your break first.`}
        />
      )}
      <View style={{ gap: 8 }}>
        <Button label="Clock out" onPress={onConfirm} />
        <Button label="Keep working" look="bare" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1 },
  pill: { borderRadius: 20, paddingHorizontal: 20, paddingVertical: 7, marginTop: 2 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  meter: { height: 6, borderRadius: 3, overflow: 'hidden' },
  range: { fontSize: 20, lineHeight: 28 },
});
