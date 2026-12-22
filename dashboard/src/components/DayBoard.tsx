import { CalendarOff } from 'lucide-react';
import { useNow } from '../lib/live';
import { dateOf, duration, timeOf } from '../lib/time';
import type { Shift, TimeEntry } from '../types';
import { Avatar, cx, Message } from './ui';

const HOUR = 3_600_000;

interface Row {
  userId: string;
  name: string;
  avatarUrl: string | null;
  shifts: Shift[];
  entries: TimeEntry[];
}

type State = { label: string; look: string; order: number };

function stateOf({ shifts, entries }: Row, now: number): State {
  const open = entries.find((entry) => !entry.clockOut);
  if (open) {
    const pause = open.breaks.find((item) => !item.endAt);
    if (pause) return { label: `On break since ${timeOf(pause.startAt)}`, look: 'text-warn', order: 1 };
    return { label: `Working since ${timeOf(open.clockIn)}`, look: 'text-good', order: 0 };
  }
  if (entries.length > 0) {
    return { label: `Done, ${duration(entries.reduce((sum, entry) => sum + entry.workedMinutes, 0))}`, look: 'text-soft', order: 4 };
  }
  const start = Date.parse(shifts[0]!.plannedStart);
  if (start > now) return { label: `Starts at ${timeOf(start)}`, look: 'text-soft', order: 3 };
  return { label: 'Not clocked in', look: 'text-bad', order: 2 };
}

function toRows(shifts: Shift[], entries: TimeEntry[]): Row[] {
  const rows = new Map<string, Row>();
  const rowFor = ({ userId, employeeName, avatarUrl }: Shift | TimeEntry) => {
    const row = rows.get(userId) ?? { userId, name: employeeName, avatarUrl, shifts: [], entries: [] };
    rows.set(userId, row);
    return row;
  };
  for (const shift of shifts) rowFor(shift).shifts.push(shift);
  for (const entry of entries) rowFor(entry).entries.push(entry);
  return [...rows.values()];
}

/** Everyone's day on one time axis: the outline is the plan, the bar is what really happened. */
export function DayBoard({ shifts, entries, today }: { shifts: Shift[]; entries: TimeEntry[]; today: string }) {
  const now = useNow(15_000);
  const rows = toRows(shifts, entries)
    .map((row) => ({ ...row, state: stateOf(row, now) }))
    .sort((a, b) => a.state.order - b.state.order || a.name.localeCompare(b.name));

  if (rows.length === 0) {
    return (
      <Message icon={CalendarOff} title="Nobody is planned today">
        Shifts for today and everyone who clocks in will show up here.
      </Message>
    );
  }

  const isToday = (time: number) => dateOf(time) === today;
  const times = [
    ...shifts.flatMap((shift) => [Date.parse(shift.plannedStart), Date.parse(shift.plannedEnd)]),
    // An entry left open since yesterday starts at the left edge.
    ...entries.flatMap((entry) => [Date.parse(entry.clockIn), entry.clockOut ? Date.parse(entry.clockOut) : now]).filter(isToday),
    ...(isToday(now) ? [now] : []),
  ];
  const from = Math.floor((Math.min(...times) - HOUR / 4) / HOUR) * HOUR;
  const to = Math.ceil((Math.max(...times) + HOUR / 4) / HOUR) * HOUR;
  const at = (time: number | string) => {
    const value = typeof time === 'string' ? Date.parse(time) : time;
    return Math.min(Math.max(((value - from) / (to - from)) * 100, 0), 100);
  };
  const span = (start: string | number, end: string | number) => ({ left: `${at(start)}%`, width: `${Math.max(at(end) - at(start), 0.3)}%` });
  const hours = (to - from) / HOUR;
  const step = hours > 14 ? 3 : 2;
  const ticks = Array.from({ length: Math.floor(hours / step) + 1 }, (_, index) => from + index * step * HOUR);

  return (
    <div className="relative overflow-x-auto px-5 pb-5">
      <div className="min-w-[34rem] sm:min-w-[42rem]">
        <div className="grid grid-cols-[9.5rem_1fr] sm:grid-cols-[13.5rem_1fr] text-xs text-faint">
          <span />
          <div className="relative h-7">
            {ticks.map((tick) => (
              <span key={tick} className="absolute -translate-x-1/2" style={{ left: `${at(tick)}%` }}>
                {timeOf(tick)}
              </span>
            ))}
          </div>
        </div>

        <ul className="relative">
          {rows.map(({ userId, name, avatarUrl, state, ...row }) => (
            <li key={userId} className="grid h-[3.75rem] grid-cols-[9.5rem_1fr] sm:grid-cols-[13.5rem_1fr] items-center border-t border-line">
              <div className="flex min-w-0 items-center gap-3 pr-4">
                <Avatar name={name} url={avatarUrl} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{name}</p>
                  <p className={cx('truncate text-xs', state.look)}>{state.label}</p>
                </div>
              </div>

              <div className="relative h-full">
                {ticks.map((tick) => (
                  <span key={tick} className="absolute inset-y-0 w-px bg-line opacity-60" style={{ left: `${at(tick)}%` }} />
                ))}
                {row.shifts.map((shift) => (
                  <span
                    key={shift.id}
                    title={`Planned ${timeOf(shift.plannedStart)} to ${timeOf(shift.plannedEnd)}, ${shift.location}`}
                    className="absolute top-1/2 h-8 -translate-y-1/2 rounded-lg border-[1.5px] border-dashed border-faint/60"
                    style={span(shift.plannedStart, shift.plannedEnd)}
                  />
                ))}
                {row.entries.map((entry) => (
                  <span
                    key={entry.id}
                    title={`Clocked in ${timeOf(entry.clockIn)}${entry.clockOut ? `, out ${timeOf(entry.clockOut)}` : ''}`}
                    className={cx('absolute top-1/2 h-4 -translate-y-1/2 rounded', entry.clockOut ? 'bg-done' : 'bg-working')}
                    style={span(entry.clockIn, entry.clockOut ?? now)}
                  />
                ))}
                {row.entries.flatMap((entry) =>
                  entry.breaks.map((item) => (
                    <span
                      key={item.id}
                      title={`Break from ${timeOf(item.startAt)}${item.endAt ? ` to ${timeOf(item.endAt)}` : ''}`}
                      className="absolute top-1/2 h-4 -translate-y-1/2 bg-raised"
                      style={span(item.startAt, item.endAt ?? now)}
                    >
                      <span className="hatched block h-full w-full" />
                    </span>
                  )),
                )}
              </div>
            </li>
          ))}
          {isToday(now) && (
            <li aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-[9.5rem] sm:left-[13.5rem]">
              <span className="absolute -top-1 bottom-0 w-0.5 -translate-x-1/2 rounded bg-ink" style={{ left: `${at(now)}%` }} />
            </li>
          )}
        </ul>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-soft">
          <Key mark="border-[1.5px] border-dashed border-faint/60">Planned</Key>
          <Key mark="bg-working">Working now</Key>
          <Key mark="bg-done">Finished</Key>
          <Key mark="hatched">Break</Key>
        </div>
      </div>
    </div>
  );
}

const Key = ({ mark, children }: { mark: string; children: string }) => (
  <span className="flex items-center gap-2">
    <span className={cx('h-3 w-5 rounded-[3px]', mark)} />
    {children}
  </span>
);
