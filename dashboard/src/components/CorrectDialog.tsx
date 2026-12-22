import { useState, type FormEvent } from 'react';
import { useCorrect } from '../lib/queries';
import { dateOf, duration, formatDate, timeOf, toInstant } from '../lib/time';
import type { TimeEntry } from '../types';
import { Avatar, Button, Dialog, Field } from './ui';

export function CorrectDialog({ entry, onClose }: { entry: TimeEntry; onClose(): void }) {
  const correct = useCorrect();
  // A forgotten clock-out starts with the planned end, which is usually right.
  const suggestedOut = entry.clockOut ?? entry.plannedEnd;
  const [form, setForm] = useState({
    inDate: dateOf(entry.clockIn),
    inTime: timeOf(entry.clockIn),
    outDate: suggestedOut ? dateOf(suggestedOut) : dateOf(entry.clockIn),
    outTime: suggestedOut ? timeOf(suggestedOut) : '',
    note: entry.correctionNote ?? '',
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((old) => ({ ...old, [key]: event.target.value }));

  const complete = form.inDate && form.inTime && form.outDate && form.outTime;
  // An untouched time keeps its seconds.
  const instant = (date: string, time: string, original: string | null) =>
    original && dateOf(original) === date && timeOf(original) === time ? original : toInstant(date, time);
  const clockIn = complete ? instant(form.inDate, form.inTime, entry.clockIn) : null;
  const clockOut = complete ? instant(form.outDate, form.outTime, entry.clockOut) : null;
  const minutes = clockIn && clockOut ? (Date.parse(clockOut) - Date.parse(clockIn)) / 60_000 : 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (clockIn && clockOut) correct.mutate({ id: entry.id, clockIn, clockOut, note: form.note.trim() }, { onSuccess: onClose });
  };

  return (
    <Dialog title="Correct time entry" onClose={onClose}>
      <div className="mb-5 flex items-center gap-3 rounded-2xl bg-well p-3.5">
        <Avatar name={entry.employeeName} url={entry.avatarUrl} size={40} />
        <div className="text-sm">
          <p className="font-semibold">{entry.employeeName}</p>
          <p className="text-soft">
            {formatDate(entry.workDate, { weekday: 'long', day: 'numeric', month: 'long' })}
            {entry.plannedStart && entry.plannedEnd && `, planned ${timeOf(entry.plannedStart)} to ${timeOf(entry.plannedEnd)}`}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Clock-in date">
            <input type="date" required className="field" value={form.inDate} onChange={set('inDate')} />
          </Field>
          <Field label="Clock-in time">
            <input type="time" required className="field" value={form.inTime} onChange={set('inTime')} />
          </Field>
          <Field label="Clock-out date">
            <input type="date" required className="field" value={form.outDate} onChange={set('outDate')} />
          </Field>
          <Field label="Clock-out time">
            <input type="time" required className="field" value={form.outTime} onChange={set('outTime')} />
          </Field>
        </div>
        <p className="text-sm text-soft" aria-live="polite">
          {!complete
            ? 'Fill in both times.'
            : minutes <= 0
              ? 'The clock-out must be after the clock-in.'
              : `${duration(minutes)} from clock-in to clock-out, before breaks.`}
        </p>
        <Field label="Note (required)" hint="The employee sees this note in the app.">
          <textarea
            required
            minLength={3}
            maxLength={500}
            rows={3}
            className="field h-auto resize-none py-2.5"
            placeholder="Why do the times change?"
            value={form.note}
            onChange={set('note')}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Keep as is</Button>
          <Button look="primary" type="submit" busy={correct.isPending} disabled={minutes <= 0 || form.note.trim().length < 3}>
            Save correction
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
