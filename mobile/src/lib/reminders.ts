import { useEffect, useState } from 'react';
import { LogBox, Platform } from 'react-native';
import { breakAdvice, runningBreak } from './clock';
import { useClock, useMyShifts } from './queries';
import { secureStorage } from './secure-storage';
import { duration, timeOf } from './time';
import type { ClockState, Shift } from './types';

/**
 * Reminders are planned on the phone itself, so they need no push server and arrive without a
 * connection. They are planned again whenever shifts or the running entry change.
 */
const KEY = 'reminders';
const BEFORE_SHIFT_MS = 15 * 60_000;
/** Early enough to finish a 30 minute break before the limit. */
const BEFORE_LIMIT_MS = 30 * 60_000;

interface Reminder {
  at: number;
  title: string;
  body: string;
}

// Expo Go on Android says that remote push is missing. Local reminders do not need it.
LogBox.ignoreLogs([/expo-notifications/]);

export function planReminders(shifts: Shift[], clock: ClockState | undefined, now: number): Reminder[] {
  const reminders: Reminder[] = shifts
    .filter((shift) => !shift.cancelledAt && shift.id !== clock?.openEntry?.shiftId)
    .map((shift) => ({
      at: Date.parse(shift.plannedStart) - BEFORE_SHIFT_MS,
      title: `Your shift starts at ${timeOf(shift.plannedStart)}`,
      body: `${shift.location}. Remember to clock in.`,
    }));

  const entry = clock?.openEntry;
  if (entry && !runningBreak(entry)) {
    const advice = breakAdvice(entry, clock.breakRules, now);
    if (advice.dueAt) {
      reminders.push({
        at: advice.dueAt - BEFORE_LIMIT_MS,
        title: 'Time for a break',
        body: `${duration(advice.requiredMinutes)} of break are required after ${duration(advice.afterMinutes)} of work. You have taken ${duration(advice.takenMinutes)}.`,
      });
    }
  }
  // iOS keeps at most 64 planned notifications.
  return reminders.filter(({ at }) => at > now + 5_000).sort((a, b) => a.at - b.at).slice(0, 40);
}

// One change at a time, so a slow update never mixes with the next one.
let queue: Promise<void> = Promise.resolve();

function schedule(reminders: Reminder[]) {
  queue = queue.then(async () => {
    try {
      const Notifications = await import('expo-notifications');
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const { at, title, body } of reminders) {
        await Notifications.scheduleNotificationAsync({
          content: { title, body },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'reminders' },
        });
      }
    } catch (error) {
      console.log('Reminders are not available here:', error);
    }
  });
}

/** Asks for permission. Returns false when reminders cannot be shown. */
export async function allowReminders(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('reminders', { name: 'Reminders', importance: Notifications.AndroidImportance.HIGH });
    }
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Reminders are off until the person turns them on in the profile. */
export function useReminderSetting() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    void secureStorage.get(KEY).then((saved) => setEnabled(saved === 'on'));
  }, []);
  return [
    enabled,
    async (next: boolean): Promise<boolean> => {
      const allowed = !next || (await allowReminders());
      const value = next && allowed;
      setEnabled(value);
      await secureStorage.set(KEY, value ? 'on' : 'off');
      return allowed;
    },
  ] as const;
}

export function useReminders(enabled: boolean) {
  const { data: clock } = useClock();
  const { data: shifts } = useMyShifts();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (!enabled) return schedule([]);
    if (clock && shifts) schedule(planReminders(shifts, clock, Date.now() + clock.offset));
  }, [enabled, clock, shifts]);
}
