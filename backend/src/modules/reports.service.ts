import type { z } from 'zod';
import { unwrap } from '../lib/errors.js';
import type { reportQuery, Totals } from '../lib/schemas.js';
import { avatarUrl, type Db } from '../lib/supabase.js';
import type { ReportRow } from '../types/database.js';

export type ReportFilter = z.infer<typeof reportQuery>;

const METRICS = [
  'workedMinutes',
  'plannedMinutes',
  'breakMinutes',
  'overtimeMinutes',
  'lateArrivals',
  'lateMinutes',
  'entries',
  'pendingEntries',
] as const satisfies (keyof Totals)[];

export function sumRows(rows: ReportRow[]): Totals {
  const totals = Object.fromEntries(METRICS.map((metric) => [metric, 0])) as Totals;
  for (const row of rows) for (const metric of METRICS) totals[metric] += row[metric];
  return totals;
}

export async function getReportRows(db: Db, { from, to, period, employeeId }: ReportFilter): Promise<ReportRow[]> {
  return unwrap(await db.rpc('report_summary', { p_from: from, p_to: to, p_period: period, p_user: employeeId }));
}

export function buildReport({ from, to, period }: ReportFilter, rows: ReportRow[]) {
  const periods = Map.groupBy(rows, (row) => row.periodStart);
  const employees = Map.groupBy(rows, (row) => row.userId);
  return {
    from,
    to,
    period,
    totals: sumRows(rows),
    periods: [...periods].map(([periodStart, items]) => ({ periodStart, ...sumRows(items) })),
    employees: [...employees]
      .map(([userId, items]) => ({
        userId,
        employeeName: items[0]!.employeeName,
        avatarUrl: avatarUrl(items[0]!.avatarPath),
        ...sumRows(items),
      }))
      .sort((a, b) => a.employeeName.localeCompare(b.employeeName)),
  };
}

/** Quotes a value, and stops spreadsheets from running a name such as "=HYPERLINK(...)" as a formula. */
export function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const hours = (minutes: number) => Number((minutes / 60).toFixed(2));

export function toCsv(rows: ReportRow[], period: ReportFilter['period']): string {
  const header = [
    { day: 'Date', week: 'Week starting', month: 'Month starting' }[period],
    'Employee',
    'Worked hours',
    'Planned hours',
    'Break minutes',
    'Overtime hours',
    'Late arrivals',
    'Late minutes',
    'Entries',
    'Awaiting approval',
  ];
  const lines = rows.map((row) => [
    row.periodStart,
    row.employeeName,
    hours(row.workedMinutes),
    hours(row.plannedMinutes),
    row.breakMinutes,
    hours(row.overtimeMinutes),
    row.lateArrivals,
    row.lateMinutes,
    row.entries,
    row.pendingEntries,
  ]);
  // The byte order mark makes Excel read names in Arabic and other scripts correctly.
  return `\uFEFF${[header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
