import { ChevronLeft, ChevronRight, FilterX, MessageSquareText, SearchX } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router';
import { CorrectDialog } from '../components/CorrectDialog';
import { PageHeader } from '../components/Shell';
import { Avatar, Button, cx, Field, LoadError, Message, Panel, Skeleton, StatusBadge } from '../components/ui';
import { useApprove, useEmployees, useEntries } from '../lib/queries';
import { dateOf, duration, formatDate, timeOf } from '../lib/time';
import type { EntryStatus, TimeEntry } from '../types';

const PAGE_SIZE = 15;
const STATUSES: EntryStatus[] = ['pending', 'approved', 'corrected'];

export function Entries() {
  // Filters live in the address, so a filtered list can be bookmarked and shared.
  const [params, setParams] = useSearchParams();
  const read = (key: string) => params.get(key) ?? undefined;
  const status = STATUSES.find((value) => value === read('status'));
  const page = Math.max(Number(read('page')) || 1, 1);
  const filter = { employeeId: read('employee'), from: read('from'), to: read('to'), status };
  const filtered = Object.values(filter).some(Boolean);

  const { data: employees } = useEmployees();
  const { data, error, refetch, isPlaceholderData } = useEntries({ ...filter, page, pageSize: PAGE_SIZE });
  const [correcting, setCorrecting] = useState<TimeEntry | null>(null);

  const set = (key: string, value: string) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (key !== 'page') next.delete('page');
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });

  const pages = data ? Math.max(Math.ceil(data.total / PAGE_SIZE), 1) : 1;

  return (
    <>
      <PageHeader title="Time entries">Check, correct and approve recorded time.</PageHeader>

      <div className="mb-4 grid grid-cols-2 items-end gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
        <Field label="Employee">
          <select className="field" value={filter.employeeId ?? ''} onChange={(event) => set('employee', event.target.value)}>
            <option value="">Everyone</option>
            {employees?.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select className="field" value={status ?? ''} onChange={(event) => set('status', event.target.value)}>
            <option value="">Any status</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value[0]!.toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input type="date" className="field" value={filter.from ?? ''} max={filter.to} onChange={(event) => set('from', event.target.value)} />
        </Field>
        <Field label="To">
          <input type="date" className="field" value={filter.to ?? ''} min={filter.from} onChange={(event) => set('to', event.target.value)} />
        </Field>
        <Button look="bare" icon={FilterX} disabled={!filtered} onClick={() => setParams({})} className="max-lg:col-span-2 max-lg:justify-self-end">
          Clear
        </Button>
      </div>

      <Panel className="overflow-hidden">
        {error && !data ? (
          <LoadError error={error} retry={() => void refetch()} />
        ) : data?.items.length === 0 ? (
          <Message
            icon={SearchX}
            title={filtered ? 'No entries match these filters' : 'No time recorded yet'}
            action={filtered && <Button onClick={() => setParams({})}>Clear filters</Button>}
          >
            {filtered ? 'Try other dates or another status.' : 'Entries appear as soon as someone clocks in with the app.'}
          </Message>
        ) : (
          <>
          {/* Phones and small tablets: one card per entry, every action within thumb reach. */}
          <ul className={cx('divide-y divide-line md:hidden', isPlaceholderData && 'opacity-60')} aria-label="Time entries">
            {data
              ? data.items.map((entry, index) => (
                  <EntryCard key={entry.id} entry={entry} index={index} onCorrect={() => setCorrecting(entry)} />
                ))
              : Array.from({ length: 5 }, (_, index) => (
                  <li key={index} className="p-4">
                    <Skeleton className="h-24" />
                  </li>
                ))}
          </ul>
          <div className="relative overflow-x-auto max-md:hidden">
            <table className={cx('w-full min-w-[58rem] text-left text-sm transition-opacity', isPlaceholderData && 'opacity-60')}>
              <thead className="text-[0.8125rem] text-faint">
                <tr className="[&>th]:px-3 [&>th]:py-3.5 [&>th]:font-medium [&>th:first-child]:pl-5">
                  <th>Employee</th>
                  <th>Planned</th>
                  <th>Clocked</th>
                  <th className="text-right">Break</th>
                  <th className="text-right">Worked</th>
                  <th className="text-right">Overtime</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data
                  ? data.items.map((entry) => <EntryRow key={entry.id} entry={entry} onCorrect={() => setCorrecting(entry)} />)
                  : Array.from({ length: 8 }, (_, index) => (
                      <tr key={index} className="border-t border-line">
                        <td colSpan={8} className="px-5 py-3">
                          <Skeleton className="h-9" />
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
          </>
        )}
        {data && data.total > 0 && (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-sm text-soft">
            <span>{data.total === 1 ? '1 entry' : `${data.total} entries`}</span>
            <span className="flex items-center gap-2">
              Page {page} of {pages}
              <Button small icon={ChevronLeft} aria-label="Previous page" disabled={page <= 1} onClick={() => set('page', String(page - 1))} />
              <Button small icon={ChevronRight} aria-label="Next page" disabled={page >= pages} onClick={() => set('page', String(page + 1))} />
            </span>
          </footer>
        )}
      </Panel>
      {correcting && <CorrectDialog entry={correcting} onClose={() => setCorrecting(null)} />}
    </>
  );
}

function EntryCard({ entry, index, onCorrect }: { entry: TimeEntry; index: number; onCorrect(): void }) {
  const approve = useApprove();
  const running = !entry.clockOut;
  return (
    <li className="enter space-y-3 p-4" style={{ '--delay': `${Math.min(index, 10) * 35}ms` } as CSSProperties}>
      <div className="flex items-center gap-3">
        <Avatar name={entry.employeeName} url={entry.avatarUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{entry.employeeName}</p>
          <p className="text-xs text-soft">{formatDate(entry.workDate, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
        </div>
        <StatusBadge status={entry.status} running={running} />
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-well p-3 text-sm">
        <div>
          <dt className="text-xs text-faint">Clocked</dt>
          <dd className="font-medium whitespace-nowrap">
            {timeOf(entry.clockIn)}–{entry.clockOut ? timeOf(entry.clockOut) : 'now'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-faint">Worked</dt>
          <dd className="font-semibold">{duration(entry.workedMinutes)}</dd>
        </div>
        <div>
          <dt className="text-xs text-faint">Overtime</dt>
          <dd className={entry.overtimeMinutes > 0 ? 'font-semibold text-warn' : 'text-faint'}>
            {entry.overtimeMinutes > 0 ? `+${duration(entry.overtimeMinutes)}` : 'None'}
          </dd>
        </div>
      </dl>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-soft">
        <span>{entry.plannedStart && entry.plannedEnd ? `Planned ${timeOf(entry.plannedStart)}–${timeOf(entry.plannedEnd)}` : 'No shift'}</span>
        <span>Break {duration(entry.breakMinutes)}</span>
        {entry.missingBreakMinutes > 0 && <span className="text-warn">{duration(entry.missingBreakMinutes)} deducted</span>}
        {entry.lateMinutes > 0 && <span className="text-bad">{duration(entry.lateMinutes)} late</span>}
      </p>
      {entry.correctionNote && (
        <p className="flex items-start gap-1.5 text-xs text-soft">
          <MessageSquareText aria-hidden className="mt-0.5 size-3 shrink-0" />
          {entry.correctedByName ? `${entry.correctedByName}: ` : ''}
          {entry.correctionNote}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button small look="bare" onClick={onCorrect}>
          Correct
        </Button>
        {!running && entry.status !== 'approved' && (
          <Button small busy={approve.isPending} onClick={() => approve.mutate(entry.id)}>
            Approve
          </Button>
        )}
      </div>
    </li>
  );
}

function EntryRow({ entry, onCorrect }: { entry: TimeEntry; onCorrect(): void }) {
  const approve = useApprove();
  const running = !entry.clockOut;
  return (
    <tr className="border-t border-line transition-colors hover:bg-well/60 [&>td]:px-3 [&>td]:py-2.5 [&>td:first-child]:pl-5 [&>td:last-child]:pr-4">
      <td>
        <div className="flex items-center gap-3">
          <Avatar name={entry.employeeName} url={entry.avatarUrl} />
          <div>
            <p className="font-semibold whitespace-nowrap">{entry.employeeName}</p>
            <p className="text-xs whitespace-nowrap text-soft">
              {formatDate(entry.workDate, { weekday: 'short', day: 'numeric', month: 'short' })}
            </p>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap">
        {entry.plannedStart && entry.plannedEnd ? (
          <>
            {timeOf(entry.plannedStart)} to {timeOf(entry.plannedEnd)}
            <p className="text-xs text-soft">{entry.location}</p>
          </>
        ) : (
          <span className="text-faint">No shift</span>
        )}
      </td>
      <td className="whitespace-nowrap">
        {timeOf(entry.clockIn)} to {entry.clockOut ? timeOf(entry.clockOut) : 'now'}
        {entry.clockOut && dateOf(entry.clockOut) !== entry.workDate && <span className="text-xs text-soft"> next day</span>}
        {entry.lateMinutes > 0 && <p className="text-xs text-bad">{duration(entry.lateMinutes)} late</p>}
      </td>
      <td className="text-right whitespace-nowrap">
        {duration(entry.breakMinutes)}
        {entry.missingBreakMinutes > 0 && (
          <p className="text-xs text-warn" title="Taken off because the required break was too short">
            {duration(entry.missingBreakMinutes)} deducted
          </p>
        )}
      </td>
      <td className="text-right font-semibold whitespace-nowrap">{duration(entry.workedMinutes)}</td>
      <td className={cx('text-right whitespace-nowrap', entry.overtimeMinutes > 0 ? 'font-semibold text-warn' : 'text-faint')}>
        {entry.overtimeMinutes > 0 ? `+${duration(entry.overtimeMinutes)}` : 'None'}
      </td>
      <td>
        <StatusBadge status={entry.status} running={running} />
        {entry.correctionNote && (
          <p className="mt-1 flex max-w-52 items-start gap-1.5 text-xs text-soft" title={`${entry.correctedByName ?? 'Manager'}: ${entry.correctionNote}`}>
            <MessageSquareText aria-hidden className="mt-0.5 size-3 shrink-0" />
            <span className="line-clamp-2">{entry.correctionNote}</span>
          </p>
        )}
      </td>
      <td>
        <div className="flex justify-end gap-1.5">
          <Button small look="bare" onClick={onCorrect}>
            Correct
          </Button>
          {/* Keeps its place when there is nothing to approve, so the buttons stay in line. */}
          <Button
            small
            className={cx((running || entry.status === 'approved') && 'invisible')}
            busy={approve.isPending}
            onClick={() => approve.mutate(entry.id)}
          >
            Approve
          </Button>
        </div>
      </td>
    </tr>
  );
}
