import { ChevronLeft, ChevronRight, MapPin, Plus, Users } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { PageHeader } from '../components/Shell';
import { ShiftDialog, type ShiftDraft } from '../components/ShiftDialog';
import { Avatar, Button, cx, LoadError, Message, Panel, Skeleton } from '../components/ui';
import { useEmployees, useShifts } from '../lib/queries';
import { addDays, duration, formatDate, timeOf, today, weekStart } from '../lib/time';
import type { Shift } from '../types';

export function Shifts() {
  const thisWeek = weekStart(today());
  const [week, setWeek] = useState(thisWeek);
  const [draft, setDraft] = useState<ShiftDraft | null>(null);
  // The phone view shows one day of the week at a time.
  const [picked, setPicked] = useState<string | null>(null);
  const { data: employees, error: employeesError, refetch: refetchEmployees } = useEmployees();
  const { data: shifts, error, refetch, isPlaceholderData } = useShifts(week);

  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  const byCell = useMemo(() => Map.groupBy(shifts ?? [], (shift) => `${shift.userId} ${shift.workDate}`), [shifts]);
  const locations = [...new Set(shifts?.map((shift) => shift.location))].sort();
  // Managers are listed only in weeks in which they have a shift.
  const people = employees?.filter(({ id, role }) => role === 'employee' || shifts?.some((shift) => shift.userId === id));
  const problem = error ?? employeesError;
  const day = picked && picked >= week && picked <= addDays(week, 6) ? picked : week === thisWeek ? today() : week;

  return (
    <>
      <PageHeader
        title="Shift planner"
        aside={
          <>
            <div className="flex items-center gap-1">
              <Button icon={ChevronLeft} aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))} />
              <Button disabled={week === thisWeek} onClick={() => setWeek(thisWeek)}>
                This week
              </Button>
              <Button icon={ChevronRight} aria-label="Next week" onClick={() => setWeek(addDays(week, 7))} />
            </div>
            <Button look="primary" icon={Plus} onClick={() => setDraft({ date: week === thisWeek ? today() : week })}>
              Plan a shift
            </Button>
          </>
        }
      >
        {formatDate(week, { day: 'numeric', month: 'long' })} to {formatDate(addDays(week, 6), { day: 'numeric', month: 'long', year: 'numeric' })}
      </PageHeader>

      <Panel className="overflow-hidden">
        {problem && !shifts ? (
          <LoadError
            error={problem}
            retry={() => {
              void refetch();
              void refetchEmployees();
            }}
          />
        ) : people?.length === 0 ? (
          <Message icon={Users} title="No employees yet">
            People appear here after they register in the mobile app.
          </Message>
        ) : (
          <>
          <div className="md:hidden">
            <div role="tablist" aria-label="Day of the week" className="grid grid-cols-7 gap-1 border-b border-line p-2">
              {days.map((value) => {
                const selected = value === day;
                const count = shifts?.filter((shift) => shift.workDate === value && !shift.cancelledAt).length ?? 0;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={formatDate(value, { weekday: 'long', day: 'numeric', month: 'long' })}
                    onClick={() => setPicked(value)}
                    className={cx(
                      'flex touch-manipulation flex-col items-center rounded-xl py-2 transition active:scale-95',
                      selected ? 'bg-action text-action-ink' : value === today() ? 'bg-well text-good' : 'text-soft',
                    )}
                  >
                    <span className="text-[0.6875rem] font-medium">{formatDate(value, { weekday: 'narrow' })}</span>
                    <span className="font-display text-base font-bold">{formatDate(value, { day: 'numeric' })}</span>
                    <span aria-hidden className={cx('mt-0.5 size-1 rounded-full', count > 0 ? (selected ? 'bg-action-ink' : 'bg-done') : 'bg-transparent')} />
                  </button>
                );
              })}
            </div>
            <ul className={cx('divide-y divide-line transition-opacity', isPlaceholderData && 'opacity-60')}>
              {!people || !shifts
                ? Array.from({ length: 5 }, (_, index) => (
                    <li key={index} className="p-4">
                      <Skeleton className="h-14" />
                    </li>
                  ))
                : people.map((person, index) => {
                    const planned = shifts.filter((shift) => shift.userId === person.id && !shift.cancelledAt);
                    const today = byCell.get(`${person.id} ${day}`) ?? [];
                    return (
                      <li key={person.id} className="enter flex items-start gap-3 px-4 py-3" style={{ '--delay': `${Math.min(index, 10) * 30}ms` } as CSSProperties}>
                        <Avatar name={person.name} url={person.avatarUrl} />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="truncate text-sm font-semibold">{person.name}</p>
                          {today.length === 0 ? (
                            <p className="text-xs text-faint">No shift</p>
                          ) : (
                            today.map((shift) => <ShiftCard key={shift.id} shift={shift} onClick={() => setDraft({ shift, date: day })} />)
                          )}
                        </div>
                        <Button
                          small
                          icon={Plus}
                          aria-label={`Plan a shift for ${person.name} on ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                          onClick={() => setDraft({ userId: person.id, location: planned[0]?.location, date: day })}
                        />
                      </li>
                    );
                  })}
            </ul>
          </div>
          <div className="relative overflow-x-auto max-md:hidden">
            <table className={cx('w-full min-w-[61rem] table-fixed border-separate border-spacing-0 text-sm transition-opacity', isPlaceholderData && 'opacity-60')}>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 w-52 bg-raised px-5 py-3 text-left text-[0.8125rem] font-medium text-faint">Employee</th>
                  {days.map((day) => (
                    <th key={day} className={cx('px-2 py-3 text-left font-medium', day === today() ? 'text-ink' : 'text-faint')}>
                      <span className="block text-[0.8125rem]">{formatDate(day, { weekday: 'short' })}</span>
                      <span className={cx('font-display text-lg font-bold', day === today() && 'text-good')}>{formatDate(day, { day: 'numeric' })}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!people || !shifts
                  ? Array.from({ length: 6 }, (_, index) => (
                      <tr key={index}>
                        <td colSpan={8} className="border-t border-line px-5 py-3">
                          <Skeleton className="h-12" />
                        </td>
                      </tr>
                    ))
                  : people.map((person) => {
                      const planned = shifts.filter((shift) => shift.userId === person.id && !shift.cancelledAt);
                      const minutes = planned.reduce((sum, shift) => sum + shift.plannedMinutes, 0);
                      return (
                        <tr key={person.id}>
                          <th className="sticky left-0 z-10 border-t border-line bg-raised px-5 py-3 text-left font-normal">
                            <div className="flex items-center gap-3">
                              <Avatar name={person.name} url={person.avatarUrl} />
                              <div className="min-w-0">
                                <p className="truncate font-semibold">{person.name}</p>
                                <p className={cx('text-xs', minutes > person.weeklyTargetHours * 60 ? 'text-warn' : 'text-soft')}>
                                  {duration(minutes)} of {person.weeklyTargetHours}h
                                </p>
                              </div>
                            </div>
                          </th>
                          {days.map((day) => (
                            <td key={day} className={cx('group border-t border-l border-line p-1.5 align-top', day === today() && 'bg-well')}>
                              <div className="flex min-h-14 flex-col gap-1.5">
                                {byCell.get(`${person.id} ${day}`)?.map((shift) => (
                                  <ShiftCard key={shift.id} shift={shift} onClick={() => setDraft({ shift, date: day })} />
                                ))}
                                <button
                                  type="button"
                                  aria-label={`Plan a shift for ${person.name} on ${formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                                  onClick={() => setDraft({ userId: person.id, location: planned[0]?.location, date: day })}
                                  className="grid min-h-6 flex-1 place-items-center rounded-lg text-faint opacity-0 transition group-hover:opacity-100 hover:bg-well hover:text-ink focus-visible:opacity-100 pointer-coarse:min-h-9 pointer-coarse:opacity-60"
                                >
                                  <Plus className="size-4" />
                                </button>
                              </div>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Panel>
      {draft && employees && <ShiftDialog draft={draft} employees={employees} locations={locations} onClose={() => setDraft(null)} />}
    </>
  );
}

function ShiftCard({ shift, onClick }: { shift: Shift; onClick(): void }) {
  const cancelled = Boolean(shift.cancelledAt);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'w-full touch-manipulation rounded-lg border px-2 py-1.5 text-left transition hover:-translate-y-px hover:border-done active:scale-[0.98]',
        cancelled ? 'border-dashed border-line text-faint' : 'border-transparent bg-good-fill',
      )}
    >
      <span className={cx('block text-[0.8125rem] font-semibold whitespace-nowrap', cancelled && 'line-through')}>
        {timeOf(shift.plannedStart)}–{timeOf(shift.plannedEnd)}
      </span>
      <span className="mt-0.5 flex items-center gap-1 text-xs text-soft">
        <MapPin aria-hidden className="size-3 shrink-0" />
        <span className="truncate">{cancelled ? 'Cancelled' : shift.location}</span>
      </span>
    </button>
  );
}
