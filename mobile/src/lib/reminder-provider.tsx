import { createContext, use, type ReactNode } from 'react';
import { useReminders, useReminderSetting } from './reminders';

const ReminderContext = createContext<ReturnType<typeof useReminderSetting>>([false, async () => false]);

/** Keeps the planned reminders up to date on every tab. */
export function ReminderProvider({ children }: { children: ReactNode }) {
  const setting = useReminderSetting();
  useReminders(setting[0]);
  return <ReminderContext value={setting}>{children}</ReminderContext>;
}

export const useReminderSwitch = () => use(ReminderContext);
