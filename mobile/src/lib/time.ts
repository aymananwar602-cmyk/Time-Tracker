/** Times are shown in the company's time zone, also when the phone is set to another one. */
let zone = 'Africa/Cairo';
export const setTimeZone = (value: string) => void (zone = value);

const pad = (value: number) => String(value).padStart(2, '0');

/** 500 becomes "8h 20m". */
export function duration(minutes: number): string {
  const total = Math.max(Math.floor(minutes), 0);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${pad(rest)}m`;
}

/** Milliseconds as a running clock, "04:07:32". */
export function stopwatch(ms: number): string {
  const seconds = Math.max(Math.floor(ms / 1000), 0);
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

export const timeOf = (at: string | number): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));

/** Hours since midnight in the company's time zone, 13.5 for 13:30. */
export function hourOf(at: number): number {
  const [hours = 0, minutes = 0] = timeOf(at).split(':').map(Number);
  return hours + minutes / 60;
}

export const dateOf = (at: string | number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));

/** Formats a plain date, which has no time zone of its own. */
export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** Weeks start on Sunday, the same as in the API. */
export const weekStart = (date: string): string => addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay());

/** "This week", "Next week" or "4 to 10 January". */
export function weekTitle(start: string, today: string): string {
  const current = weekStart(today);
  if (start === current) return 'This week';
  if (start === addDays(current, 7)) return 'Next week';
  if (start === addDays(current, -7)) return 'Last week';
  const end = addDays(start, 6);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${formatDate(start, sameMonth ? { day: 'numeric' } : undefined)} to ${formatDate(end, { day: 'numeric', month: 'short' })}`;
}
