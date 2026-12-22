import { CheckCheck } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CorrectDialog } from '../components/CorrectDialog';
import { DayBoard } from '../components/DayBoard';
import { HoursChart } from '../components/HoursChart';
import { PageHeader } from '../components/Shell';
import { Avatar, Button, CountUp, LoadError, Message, Panel, Skeleton } from '../components/ui';
import { useApprove, useDashboard, useEntries } from '../lib/queries';
import { duration, formatDate, timeOf } from '../lib/time';
import type { DashboardSummary, TimeEntry } from '../types';

function Kpi({ label, value, index, children }: { label: string; value: ReactNode; index: number; children: ReactNode }) {
  return (
    <div className="glass lift enter relative flex min-h-34 flex-col rounded-2xl p-5" style={{ '--delay': `${index * 70}ms` } as CSSProperties}>
      <p className="text-sm font-medium text-soft">{label}</p>
      <p className="mt-1.5 font-display text-[2rem] leading-none font-extrabold tracking-tight">{value}</p>
      <div className="mt-auto pt-3 text-[0.8125rem] text-soft">{children}</div>
    </div>
  );
}

function Kpis({ kpis, entries }: DashboardSummary) {
  const open = entries.filter((entry) => !entry.clockOut);
  const share = kpis.weekPlannedMinutes > 0 ? kpis.weekWorkedMinutes / kpis.weekPlannedMinutes : 0;
  const late = entries.filter((entry) => entry.lateMinutes > 0);
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi index={0} label="Clocked in now" value={<CountUp value={kpis.clockedInNow} />}>
        <div className="flex items-center gap-3">
          {open.length > 0 && (
            <span className="flex -space-x-2">
              {open.slice(0, 4).map((entry) => (
                <span key={entry.id} className="rounded-full ring-2 ring-raised">
                  <Avatar name={entry.employeeName} url={entry.avatarUrl} size={26} />
                </span>
              ))}
            </span>
          )}
          {open.length === 0 ? 'Nobody is working right now' : kpis.onBreakNow > 0 ? `${kpis.onBreakNow} on a break` : 'Nobody on a break'}
        </div>
      </Kpi>
      <Kpi index={1} label="Hours this week" value={<CountUp value={kpis.weekWorkedMinutes} format={duration} />}>
        <span
          role="progressbar"
          aria-label="Share of planned hours worked"
          aria-valuenow={Math.round(Math.min(share, 1) * 100)}
          className="mb-2 block h-1.5 overflow-hidden rounded-full bg-well"
        >
          <span
            className="block h-full origin-left rounded-full bg-done transition-[width] duration-700 ease-out"
            style={{ width: `${Math.min(share * 100, 100)}%` }}
          />
        </span>
        of {duration(kpis.weekPlannedMinutes)} planned until today
      </Kpi>
      <Kpi index={2} label="Overtime this week" value={<CountUp value={kpis.weekOvertimeMinutes} format={duration} />}>
        Beyond the planned hours of each day
      </Kpi>
      <Kpi index={3} label="Late arrivals today" value={<CountUp value={kpis.lateToday} />}>
        {late.length === 0
          ? 'Everyone so far was on time'
          : late.map((entry) => `${entry.employeeName.split(' ')[0]} by ${duration(entry.lateMinutes)}`).join(', ')}
      </Kpi>
    </div>
  );
}

function Approvals({ total }: { total: number }) {
  const { data, error, refetch } = useEntries({ status: 'pending', pageSize: 12 });
  const approve = useApprove();
  const [correcting, setCorrecting] = useState<TimeEntry | null>(null);
  const waiting = data?.items.filter((entry) => entry.clockOut).slice(0, 5);

  return (
    <Panel
      title="Waiting for approval"
      aside={
        total > 0 && (
          <Link to="/entries?status=pending" className="text-sm font-medium text-done hover:underline">
            See all {total}
          </Link>
        )
      }
    >
      {error ? (
        <LoadError error={error} retry={() => void refetch()} />
      ) : !waiting ? (
        <div className="space-y-3 p-5 pt-0">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-11" />
          ))}
        </div>
      ) : waiting.length === 0 ? (
        <Message icon={CheckCheck} title="All caught up">
          Finished entries show up here until someone approves them.
        </Message>
      ) : (
        <ul className="px-5 pb-3">
          {waiting.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5">
              <Avatar name={entry.employeeName} url={entry.avatarUrl} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{entry.employeeName}</p>
                <p className="truncate text-xs text-soft">
                  {formatDate(entry.workDate, { weekday: 'short', day: 'numeric', month: 'short' })}, {timeOf(entry.clockIn)} to{' '}
                  {entry.clockOut && timeOf(entry.clockOut)}, {duration(entry.workedMinutes)}
                </p>
              </div>
              <span className="flex gap-1.5 max-[26rem]:w-full max-[26rem]:justify-end">
                <Button small look="bare" onClick={() => setCorrecting(entry)}>
                  Correct
                </Button>
                <Button small busy={approve.isPending && approve.variables === entry.id} onClick={() => approve.mutate(entry.id)}>
                  Approve
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {correcting && <CorrectDialog entry={correcting} onClose={() => setCorrecting(null)} />}
    </Panel>
  );
}

export function Dashboard() {
  const { data, error, refetch } = useDashboard();

  if (error && !data) {
    return (
      <Panel>
        <LoadError error={error} retry={() => void refetch()} />
      </Panel>
    );
  }
  return (
    <>
      <PageHeader title="Dashboard">
        {data ? formatDate(data.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Loading today'}
      </PageHeader>
      {!data ? (
        <div className="space-y-4" aria-busy>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-34 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-4">
          <Kpis {...data} />
          <Panel title="Who is working today">
            <DayBoard shifts={data.shifts} entries={data.entries} today={data.today} />
          </Panel>
          <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
            <Panel title="Hours in the last 14 days">
              <HoursChart
                bars={data.trend.map((day) => ({
                  key: day.day,
                  label: formatDate(day.day, { day: 'numeric' }),
                  title: formatDate(day.day, { weekday: 'long', day: 'numeric', month: 'short' }),
                  ...day,
                }))}
              />
            </Panel>
            <Approvals total={data.kpis.pendingApprovals} />
          </div>
        </div>
      )}
    </>
  );
}
