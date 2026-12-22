import { Download, FileSpreadsheet, SearchX } from 'lucide-react';
import { useState } from 'react';
import { HoursChart } from '../components/HoursChart';
import { PageHeader } from '../components/Shell';
import { Avatar, Button, cx, Field, LoadError, Message, Panel, Segmented, Skeleton } from '../components/ui';
import { useEmployees, useExport, useReport, useSavedExports } from '../lib/queries';
import { addDays, dateOf, duration, formatDate, monthStart, timeOf, today, weekStart } from '../lib/time';
import type { Period, Report } from '../types';

const PERIODS = [
  { value: 'day', label: 'By day' },
  { value: 'week', label: 'By week' },
  { value: 'month', label: 'By month' },
] satisfies { value: Period; label: string }[];

const presets = () => {
  const now = today();
  const week = weekStart(now);
  const month = monthStart(now);
  return [
    { label: 'This week', from: week, to: addDays(week, 6), period: 'day' },
    { label: 'Last week', from: addDays(week, -7), to: addDays(week, -1), period: 'day' },
    { label: 'This month', from: month, to: addDays(monthStart(addDays(month, 32)), -1), period: 'week' },
    { label: 'Last 90 days', from: addDays(now, -89), to: now, period: 'month' },
  ] satisfies { label: string; from: string; to: string; period: Period }[];
};

function periodTitle(start: string, { period, from, to }: Report): string {
  if (period === 'day') return formatDate(start, { weekday: 'long', day: 'numeric', month: 'short' });
  if (period === 'month') return formatDate(start, { month: 'long', year: 'numeric' });
  const end = addDays(start, 6);
  return `${formatDate(start < from ? from : start)} to ${formatDate(end > to ? to : end)}`;
}

const periodLabel = (start: string, period: Period) =>
  formatDate(start, period === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' });

export function Reports() {
  const [filter, setFilter] = useState(() => {
    const { label: _, ...range } = presets()[1]!;
    return { ...range, employeeId: '' } as { from: string; to: string; period: Period; employeeId: string };
  });
  const change = (values: Partial<typeof filter>) => setFilter((old) => ({ ...old, ...values }));
  const { data: employees } = useEmployees();
  const { data: report, error, refetch, isPlaceholderData } = useReport(filter);
  const exportCsv = useExport();
  const validRange = Boolean(filter.from && filter.to && filter.from <= filter.to);

  return (
    <>
      <PageHeader
        title="Reports"
        aside={
          <Button look="primary" icon={Download} busy={exportCsv.isPending} disabled={!validRange} onClick={() => exportCsv.mutate(filter)}>
            Export CSV
          </Button>
        }
      >
        Hours, overtime and late arrivals.
      </PageHeader>

      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {presets().map(({ label, ...range }) => {
          const active = range.from === filter.from && range.to === filter.to;
          return (
            <Button key={label} small look={active ? 'selected' : 'quiet'} aria-pressed={active} onClick={() => change(range)}>
              {label}
            </Button>
          );
        })}
      </div>
      <div className="mb-4 grid grid-cols-2 items-end gap-3 lg:grid-cols-[1fr_1fr_1.3fr_auto]">
        <Field label="From">
          <input type="date" className="field" value={filter.from} max={filter.to} onChange={(event) => change({ from: event.target.value })} />
        </Field>
        <Field label="To">
          <input type="date" className="field" value={filter.to} min={filter.from} onChange={(event) => change({ to: event.target.value })} />
        </Field>
        <Field label="Employee">
          <select className="field" value={filter.employeeId} onChange={(event) => change({ employeeId: event.target.value })}>
            <option value="">Everyone</option>
            {employees?.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="max-lg:col-span-2">
          <Segmented label="Group by" value={filter.period} options={PERIODS} onChange={(period) => change({ period })} />
        </div>
      </div>

      {error && !isPlaceholderData ? (
        <Panel>
          <LoadError error={error} retry={() => void refetch()} />
        </Panel>
      ) : !report ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : report.employees.length === 0 ? (
        <Panel>
          <Message icon={SearchX} title="No hours in this period">
            Choose other dates or another employee.
          </Message>
        </Panel>
      ) : (
        <div className={cx('space-y-4 transition-opacity', isPlaceholderData && 'opacity-60')}>
          <Summary report={report} />
          <Panel title="Hours over time">
            <HoursChart
              bars={report.periods.map((item) => ({
                key: item.periodStart,
                label: periodLabel(item.periodStart, report.period),
                title: periodTitle(item.periodStart, report),
                workedMinutes: item.workedMinutes,
                overtimeMinutes: item.overtimeMinutes,
              }))}
            />
          </Panel>
          <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
            <ByEmployee report={report} />
            <SavedExports />
          </div>
        </div>
      )}
    </>
  );
}

function Summary({ report: { totals } }: { report: Report }) {
  const items = [
    ['Worked', duration(totals.workedMinutes), `of ${duration(totals.plannedMinutes)} planned`],
    ['Overtime', duration(totals.overtimeMinutes), 'beyond the planned hours'],
    ['Late arrivals', String(totals.lateArrivals), totals.lateArrivals ? `${duration(totals.lateMinutes)} in total` : 'everyone was on time'],
    ['Entries', String(totals.entries), totals.pendingEntries ? `${totals.pendingEntries} waiting for approval` : 'all checked'],
  ] as const;
  return (
    <dl className="glass enter grid grid-cols-2 gap-y-5 rounded-2xl py-5 lg:grid-cols-4">
      {items.map(([label, value, note], index) => (
        <div key={label} className={cx('border-line px-5', index % 2 === 1 && 'border-l', index === 2 && 'lg:border-l')}>
          <dt className="text-sm text-soft">{label}</dt>
          <dd>
            <span className="mt-1 block font-display text-2xl font-extrabold tracking-tight max-[22rem]:text-xl">{value}</span>
            <span className="text-[0.8125rem] text-faint">{note}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ByEmployee({ report }: { report: Report }) {
  return (
    <Panel title="By employee" className="overflow-hidden">
      <ul className="divide-y divide-line border-t border-line sm:hidden">
        {report.employees.map((row) => {
          const difference = row.workedMinutes - row.plannedMinutes;
          return (
            <li key={row.userId} className="space-y-2.5 px-5 py-3.5">
              <span className="flex items-center gap-3 font-semibold">
                <Avatar name={row.employeeName} url={row.avatarUrl} size={30} />
                <span className="min-w-0 flex-1 truncate">{row.employeeName}</span>
                <span>{duration(row.workedMinutes)}</span>
              </span>
              <dl className="grid grid-cols-4 gap-2 text-xs">
                {[
                  ['Planned', duration(row.plannedMinutes), 'text-soft'],
                  ['Difference', difference === 0 ? '0m' : `${difference > 0 ? '+' : '−'}${duration(Math.abs(difference))}`, 'text-soft'],
                  ['Overtime', duration(row.overtimeMinutes), row.overtimeMinutes ? 'font-semibold text-warn' : 'text-faint'],
                  ['Late', String(row.lateArrivals), row.lateArrivals ? 'text-bad' : 'text-faint'],
                ].map(([label, value, look]) => (
                  <div key={label}>
                    <dt className="text-faint">{label}</dt>
                    <dd className={look}>{value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
      <div className="relative overflow-x-auto max-sm:hidden">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="text-[0.8125rem] text-faint">
            <tr className="[&>th]:px-3 [&>th]:pb-2.5 [&>th]:text-right [&>th]:font-medium [&>th:first-child]:pl-5 [&>th:first-child]:text-left [&>th:last-child]:pr-5">
              <th>Employee</th>
              <th>Worked</th>
              <th>Planned</th>
              <th>Difference</th>
              <th>Overtime</th>
              <th>Late arrivals</th>
            </tr>
          </thead>
          <tbody>
            {report.employees.map((row) => {
              const difference = row.workedMinutes - row.plannedMinutes;
              return (
                <tr key={row.userId} className="border-t border-line transition-colors hover:bg-well/60 [&>td]:px-3 [&>td]:py-2.5 [&>td]:text-right [&>td]:whitespace-nowrap [&>td:first-child]:pl-5 [&>td:last-child]:pr-5">
                  <td>
                    <span className="flex items-center gap-3 font-semibold">
                      <Avatar name={row.employeeName} url={row.avatarUrl} size={30} />
                      {row.employeeName}
                    </span>
                  </td>
                  <td className="font-semibold">{duration(row.workedMinutes)}</td>
                  <td className="text-soft">{duration(row.plannedMinutes)}</td>
                  <td className="text-soft">{difference === 0 ? '0m' : `${difference > 0 ? '+' : '−'}${duration(Math.abs(difference))}`}</td>
                  <td className={row.overtimeMinutes ? 'font-semibold text-warn' : 'text-faint'}>{duration(row.overtimeMinutes)}</td>
                  <td className={row.lateArrivals ? 'text-bad' : 'text-faint'}>{row.lateArrivals}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function SavedExports() {
  const { data, error, refetch } = useSavedExports();
  return (
    <Panel title="Saved exports">
      {error ? (
        <LoadError error={error} retry={() => void refetch()} />
      ) : !data ? (
        <div className="space-y-3 p-5 pt-0">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : data.length === 0 ? (
        <Message icon={FileSpreadsheet} title="No exports yet">
          Every CSV you export is also kept here.
        </Message>
      ) : (
        <ul className="px-5 pb-4">
          {data.map((file) => {
            const [, from, to, by] = /_(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)_by-(\w+?)_/.exec(file.name) ?? [];
            return (
              <li key={file.name} className="border-t border-line">
                <a href={file.url} className="group -mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors hover:bg-well">
                  <FileSpreadsheet aria-hidden className="size-4 shrink-0 text-done" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium group-hover:underline">
                      {from && to ? `${formatDate(from)} to ${formatDate(to)}, by ${by}` : file.name}
                    </span>
                    <span className="block text-xs text-faint">
                      Exported {formatDate(dateOf(file.createdAt))} at {timeOf(file.createdAt)}
                    </span>
                  </span>
                  <Download aria-hidden className="size-4 shrink-0 text-faint" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
