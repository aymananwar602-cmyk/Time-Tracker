import { useState, type FormEvent } from 'react';
import { useCancelShift, useSaveShift } from '../lib/queries';
import { addDays, dateOf, duration, timeOf, toInstant } from '../lib/time';
import type { Employee, Shift } from '../types';
import { Button, Dialog, Field } from './ui';

export interface ShiftDraft {
  shift?: Shift;
  userId?: string;
  /** Where this person usually works. */
  location?: string;
  date: string;
}

export function ShiftDialog({
  draft: { shift, userId, location, date },
  employees,
  locations,
  onClose,
}: {
  draft: ShiftDraft;
  employees: Employee[];
  locations: string[];
  onClose(): void;
}) {
  const save = useSaveShift();
  const cancel = useCancelShift();
  const [form, setForm] = useState({
    userId: shift?.userId ?? userId ?? '',
    date: shift ? dateOf(shift.plannedStart) : date,
    start: shift ? timeOf(shift.plannedStart) : '09:00',
    end: shift ? timeOf(shift.plannedEnd) : '17:30',
    location: shift?.location ?? location ?? '',
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((old) => ({ ...old, [key]: event.target.value }));

  const complete = form.date && form.start && form.end;
  const overnight = form.end <= form.start;
  const plannedStart = complete ? toInstant(form.date, form.start) : '';
  const plannedEnd = complete ? toInstant(overnight ? addDays(form.date, 1) : form.date, form.end) : '';
  const minutes = complete ? (Date.parse(plannedEnd) - Date.parse(plannedStart)) / 60_000 : 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { id: shift?.id, userId: form.userId, plannedStart, plannedEnd, location: form.location.trim() },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog title={shift ? 'Change shift' : 'Plan a shift'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Employee">
          <select required className="field" value={form.userId} onChange={set('userId')}>
            <option value="" disabled>
              Choose an employee
            </option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div className="max-sm:col-span-2">
            <Field label="Date">
              <input type="date" required className="field" value={form.date} onChange={set('date')} />
            </Field>
          </div>
          <Field label="Start">
            <input type="time" required className="field" value={form.start} onChange={set('start')} />
          </Field>
          <Field label="End">
            <input type="time" required className="field" value={form.end} onChange={set('end')} />
          </Field>
        </div>
        <p className="text-sm text-soft" aria-live="polite">
          {complete && `${duration(minutes)} including breaks${overnight ? ', ends the next day' : ''}.`}
        </p>
        <Field label="Location">
          <input required minLength={2} maxLength={80} list="locations" className="field" value={form.location} onChange={set('location')} />
          <datalist id="locations">
            {locations.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {shift && (
            <Button
              look={shift.cancelledAt ? 'quiet' : 'danger'}
              className="mr-auto"
              busy={cancel.isPending}
              onClick={() => cancel.mutate({ id: shift.id, cancelled: !shift.cancelledAt }, { onSuccess: onClose })}
            >
              {shift.cancelledAt ? 'Restore shift' : 'Cancel shift'}
            </Button>
          )}
          <Button look="primary" type="submit" busy={save.isPending}>
            {shift ? 'Save shift' : 'Plan shift'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
