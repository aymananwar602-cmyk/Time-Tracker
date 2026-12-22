import { z } from 'zod';

export const idParams = z.object({ id: z.uuid() });
export const dateOnly = z.iso.date();
export const timestamp = z.iso.datetime({ offset: true });

const role = z.enum(['employee', 'manager', 'admin']);
export const entryStatus = z.enum(['pending', 'approved', 'corrected']);

export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const errorResponse = z.object({ statusCode: z.number(), error: z.string(), message: z.string() });
/** Error answers for the API docs. */
export const errorResponses = { '4xx': errorResponse } as const;

export const employeeSchema = z.object({
  id: z.string(),
  name: z.string(),
  role,
  weeklyTargetHours: z.number(),
  avatarUrl: z.string().nullable(),
});

export const meSchema = employeeSchema.extend({
  email: z.string(),
  /** Company time zone. All dates and planned times are shown in it. */
  timezone: z.string(),
});

export const sessionSchema = z.object({ accessToken: z.string(), refreshToken: z.string(), expiresAt: z.number() });

export const shiftSchema = z.object({
  id: z.string(),
  userId: z.string(),
  employeeName: z.string(),
  avatarUrl: z.string().nullable(),
  workDate: z.string(),
  plannedStart: z.string(),
  plannedEnd: z.string(),
  plannedMinutes: z.number(),
  location: z.string(),
  cancelledAt: z.string().nullable(),
});

export const breakSchema = z.object({
  id: z.string(),
  timeEntryId: z.string(),
  startAt: z.string(),
  endAt: z.string().nullable(),
});

export const entrySchema = z.object({
  id: z.string(),
  userId: z.string(),
  employeeName: z.string(),
  avatarUrl: z.string().nullable(),
  shiftId: z.string().nullable(),
  plannedStart: z.string().nullable(),
  plannedEnd: z.string().nullable(),
  location: z.string().nullable(),
  workDate: z.string(),
  clockIn: z.string(),
  clockOut: z.string().nullable(),
  status: entryStatus,
  correctedByName: z.string().nullable(),
  correctionNote: z.string().nullable(),
  breakMinutes: z.number(),
  /** Taken off because a required break was skipped or too short. */
  missingBreakMinutes: z.number(),
  workedMinutes: z.number(),
  targetMinutes: z.number(),
  overtimeMinutes: z.number(),
  lateMinutes: z.number(),
  breaks: z.array(breakSchema),
});

export const entryPage = z.object({
  items: z.array(entrySchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
});

export const breakRuleSchema = z.object({ minWorkMinutes: z.number(), requiredBreakMinutes: z.number() });

const totals = z.object({
  workedMinutes: z.number(),
  plannedMinutes: z.number(),
  breakMinutes: z.number(),
  overtimeMinutes: z.number(),
  lateArrivals: z.number(),
  lateMinutes: z.number(),
  entries: z.number(),
  pendingEntries: z.number(),
});
export type Totals = z.infer<typeof totals>;

export const reportQuery = z
  .object({
    from: dateOnly,
    to: dateOnly,
    period: z.enum(['day', 'week', 'month']).default('day'),
    employeeId: z.uuid().optional(),
  })
  .refine(({ from, to }) => from <= to, 'The start date must be before the end date')
  .refine(({ from, to }) => Date.parse(to) - Date.parse(from) <= 366 * 86_400_000, 'Choose a range of at most one year');

export const reportSchema = z.object({
  from: z.string(),
  to: z.string(),
  period: z.enum(['day', 'week', 'month']),
  totals,
  periods: z.array(totals.extend({ periodStart: z.string() })),
  employees: z.array(
    totals.extend({ userId: z.string(), employeeName: z.string(), avatarUrl: z.string().nullable() }),
  ),
});

export const dashboardSchema = z.object({
  today: z.string(),
  kpis: z.object({
    clockedInNow: z.number(),
    onBreakNow: z.number(),
    weekWorkedMinutes: z.number(),
    weekPlannedMinutes: z.number(),
    weekOvertimeMinutes: z.number(),
    lateToday: z.number(),
    pendingApprovals: z.number(),
  }),
  /** Worked and overtime minutes for each of the last 14 days. */
  trend: z.array(z.object({ day: z.string(), workedMinutes: z.number(), overtimeMinutes: z.number() })),
  /** Today's planned shifts, and every entry that started today or is still running. */
  shifts: z.array(shiftSchema),
  entries: z.array(entrySchema),
});
