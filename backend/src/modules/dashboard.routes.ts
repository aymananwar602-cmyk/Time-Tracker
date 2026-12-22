import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { addDays } from '../lib/dates.js';
import { unwrap } from '../lib/errors.js';
import { ENTRY_COLUMNS, getContext, SHIFT_COLUMNS, withAvatar, withBreaks } from '../lib/queries.js';
import { dashboardSchema, errorResponses } from '../lib/schemas.js';
import { requireManager, userOf } from '../plugins/auth.js';
import { getReportRows, sumRows } from './reports.service.js';

const TREND_DAYS = 14;

export const dashboardRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/dashboard/summary',
    {
      onRequest: requireManager,
      schema: {
        tags: ['Dashboard'],
        summary: 'Key figures, the daily trend, and who is working today',
        response: { 200: dashboardSchema, ...errorResponses },
      },
    },
    async (request) => {
      const { db } = userOf(request);
      const { today, weekStart } = await getContext(db);
      const trendStart = addDays(today, 1 - TREND_DAYS);

      const [entryRows, shiftRows, pending, week, days] = await Promise.all([
        db
          .from('time_entry_details')
          .select(ENTRY_COLUMNS)
          .or(`work_date.eq.${today},clock_out.is.null`)
          .order('clock_in'),
        db
          .from('shift_details')
          .select(SHIFT_COLUMNS)
          .eq('work_date', today)
          .is('cancelled_at', null)
          .order('planned_start'),
        db
          .from('time_entry_details')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending')
          .not('clock_out', 'is', null),
        getReportRows(db, { from: weekStart, to: today, period: 'week' }),
        getReportRows(db, { from: trendStart, to: today, period: 'day' }),
      ]);

      const entries = await withBreaks(db, unwrap(entryRows));
      const open = entries.filter((entry) => !entry.clockOut);
      const weekTotals = sumRows(week);
      const byDay = Map.groupBy(days, (row) => row.periodStart);

      return {
        today,
        kpis: {
          clockedInNow: open.length,
          onBreakNow: open.filter((entry) => entry.breaks.some((item) => !item.endAt)).length,
          weekWorkedMinutes: weekTotals.workedMinutes,
          weekPlannedMinutes: weekTotals.plannedMinutes,
          weekOvertimeMinutes: weekTotals.overtimeMinutes,
          lateToday: entries.filter((entry) => entry.workDate === today && entry.lateMinutes > 0).length,
          pendingApprovals: pending.count ?? 0,
        },
        trend: Array.from({ length: TREND_DAYS }, (_, index) => {
          const day = addDays(trendStart, index);
          const { workedMinutes, overtimeMinutes } = sumRows(byDay.get(day) ?? []);
          return { day, workedMinutes, overtimeMinutes };
        }),
        shifts: unwrap(shiftRows).map(withAvatar),
        entries,
      };
    },
  );
};
