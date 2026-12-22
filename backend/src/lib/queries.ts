import type { z } from 'zod';
import { unwrap } from './errors.js';
import type { breakSchema, entrySchema, shiftSchema } from './schemas.js';
import { avatarUrl, type Db } from './supabase.js';

export const SHIFT_COLUMNS =
  'id, userId:user_id, employeeName:employee_name, avatarPath:avatar_path, workDate:work_date, plannedStart:planned_start, plannedEnd:planned_end, plannedMinutes:planned_minutes, location, cancelledAt:cancelled_at';

export const ENTRY_COLUMNS =
  'id, userId:user_id, employeeName:employee_name, avatarPath:avatar_path, shiftId:shift_id, plannedStart:planned_start, plannedEnd:planned_end, location, workDate:work_date, clockIn:clock_in, clockOut:clock_out, status, correctedByName:corrected_by_name, correctionNote:correction_note, breakMinutes:break_minutes, missingBreakMinutes:missing_break_minutes, workedMinutes:worked_minutes, targetMinutes:target_minutes, overtimeMinutes:overtime_minutes, lateMinutes:late_minutes';

const BREAK_COLUMNS = 'id, timeEntryId:time_entry_id, startAt:start_at, endAt:end_at';

export type Shift = z.infer<typeof shiftSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type Break = z.infer<typeof breakSchema>;

/** Swaps the storage path for a URL that apps can load. */
export function withAvatar<T extends { avatarPath: string | null }>({ avatarPath, ...row }: T) {
  return { ...row, avatarUrl: avatarUrl(avatarPath) };
}

type EntryRow = Omit<Entry, 'breaks' | 'avatarUrl'> & { avatarPath: string | null };

export async function withBreaks(db: Db, rows: EntryRow[]): Promise<Entry[]> {
  if (rows.length === 0) return [];
  const breaks = unwrap(
    await db
      .from('breaks')
      .select(BREAK_COLUMNS)
      .in('time_entry_id', rows.map((row) => row.id))
      .order('start_at'),
  );
  const byEntry = Map.groupBy(breaks, (item) => item.timeEntryId);
  return rows.map((row) => ({ ...withAvatar(row), breaks: byEntry.get(row.id) ?? [] }));
}

export async function getEntry(db: Db, id: string): Promise<Entry> {
  const row = unwrap(await db.from('time_entry_details').select(ENTRY_COLUMNS).eq('id', id).maybeSingle());
  const [entry] = await withBreaks(db, [row]);
  return entry!;
}

export async function getBreak(db: Db, id: string): Promise<Break> {
  return unwrap(await db.from('breaks').select(BREAK_COLUMNS).eq('id', id).maybeSingle());
}

export async function getShift(db: Db, id: string): Promise<Shift> {
  return withAvatar(unwrap(await db.from('shift_details').select(SHIFT_COLUMNS).eq('id', id).maybeSingle()));
}

/** Company time zone, today's date and the first day of this week, as the database sees them. */
export const getContext = async (db: Db) => unwrap(await db.rpc('app_context'));
