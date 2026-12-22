import type { BreakRule, TimeEntry } from './types';

type Entry = Pick<TimeEntry, 'clockIn' | 'clockOut' | 'breaks'>;

export function breakMs({ breaks }: Entry, now: number): number {
  return breaks.reduce((sum, { startAt, endAt }) => sum + Math.max((endAt ? Date.parse(endAt) : now) - Date.parse(startAt), 0), 0);
}

/** Time at work without breaks. It stands still while a break is running. */
export function workedMs(entry: Entry, now: number): number {
  const end = entry.clockOut ? Date.parse(entry.clockOut) : now;
  return Math.max(end - Date.parse(entry.clockIn) - breakMs(entry, now), 0);
}

export const runningBreak = ({ breaks }: Entry) => breaks.find((item) => !item.endAt) ?? null;

/** The part of the entry that was worked, as pieces between the breaks. */
export function workPieces(entry: Entry, now: number): [number, number][] {
  const pieces: [number, number][] = [];
  let from = Date.parse(entry.clockIn);
  for (const { startAt, endAt } of entry.breaks) {
    pieces.push([from, Date.parse(startAt)]);
    from = endAt ? Date.parse(endAt) : now;
  }
  if (!runningBreak(entry)) pieces.push([from, entry.clockOut ? Date.parse(entry.clockOut) : now]);
  return pieces.filter(([start, end]) => end > start);
}

export interface BreakAdvice {
  state: 'ok' | 'soon' | 'missing' | 'none';
  takenMinutes: number;
  requiredMinutes: number;
  afterMinutes: number;
  /** Minutes that are taken off if the person clocks out now. Same rule as in the database. */
  deductedMinutes: number;
  /** When the limit of the next rule is reached, if the person keeps working. */
  dueAt: number | null;
}

const SOON_MINUTES = 45;

export function breakAdvice(entry: Entry, rules: BreakRule[], now: number): BreakAdvice {
  const worked = Math.floor(workedMs(entry, now) / 60_000);
  const taken = Math.floor(breakMs(entry, now) / 60_000);
  const base = { takenMinutes: taken, deductedMinutes: 0, dueAt: null };
  const open = [...rules].sort((a, b) => a.minWorkMinutes - b.minWorkMinutes).filter((rule) => rule.requiredBreakMinutes > taken);

  const broken = open.filter((rule) => worked > rule.minWorkMinutes);
  const worst = broken.at(-1);
  if (worst) {
    return {
      ...base,
      state: 'missing',
      requiredMinutes: worst.requiredBreakMinutes,
      afterMinutes: worst.minWorkMinutes,
      deductedMinutes: Math.max(...broken.map((rule) => Math.min(rule.requiredBreakMinutes - taken, worked - rule.minWorkMinutes))),
    };
  }

  const next = open[0];
  if (!next) return { ...base, state: rules.length > 0 ? 'ok' : 'none', requiredMinutes: 0, afterMinutes: 0 };
  const left = next.minWorkMinutes - worked;
  return {
    ...base,
    state: left <= SOON_MINUTES ? 'soon' : 'ok',
    requiredMinutes: next.requiredBreakMinutes,
    afterMinutes: next.minWorkMinutes,
    dueAt: now + left * 60_000,
  };
}
