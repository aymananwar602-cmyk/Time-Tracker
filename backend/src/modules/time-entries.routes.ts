import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { unwrap } from '../lib/errors.js';
import {
  ENTRY_COLUMNS,
  getBreak,
  getContext,
  getEntry,
  SHIFT_COLUMNS,
  withAvatar,
  withBreaks,
} from '../lib/queries.js';
import {
  breakRuleSchema,
  breakSchema,
  dateOnly,
  entryPage,
  entrySchema,
  entryStatus,
  errorResponses,
  idParams,
  pagination,
  shiftSchema,
  timestamp,
} from '../lib/schemas.js';
import type { Db } from '../lib/supabase.js';
import { authenticate, requireManager, userOf } from '../plugins/auth.js';

const tags = ['Time entries'];
const dateRange = z.object({ from: dateOnly.optional(), to: dateOnly.optional() });
const validRange = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const rangeMessage = 'The start date must be before the end date';

type EntryFilter = z.infer<typeof pagination> &
  z.infer<typeof dateRange> & { userId?: string; status?: z.infer<typeof entryStatus> };

async function listEntries(db: Db, { page, pageSize, from, to, userId, status }: EntryFilter) {
  const first = (page - 1) * pageSize;
  let query = db
    .from('time_entry_details')
    .select(ENTRY_COLUMNS, { count: 'exact' })
    .order('clock_in', { ascending: false })
    .range(first, first + pageSize - 1);
  if (userId) query = query.eq('user_id', userId);
  if (from) query = query.gte('work_date', from);
  if (to) query = query.lte('work_date', to);
  if (status) query = query.eq('status', status);

  const result = await query;
  // A page past the end is an empty page, not an error.
  if (result.error?.code === 'PGRST103') return { items: [], page, pageSize, total: result.count ?? 0 };
  return { items: await withBreaks(db, unwrap(result)), page, pageSize, total: result.count ?? 0 };
}

export const timeEntryRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/time-entries/current',
    {
      onRequest: authenticate,
      schema: {
        tags,
        summary: "Everything the time clock shows: running entry, today's shifts and entries, break rules",
        response: {
          200: z.object({
            serverTime: z.string(),
            openEntry: entrySchema.nullable(),
            todayShifts: z.array(shiftSchema),
            todayEntries: z.array(entrySchema),
            breakRules: z.array(breakRuleSchema),
          }),
          ...errorResponses,
        },
      },
    },
    async (request) => {
      const { db, id } = userOf(request);
      const { today, now } = await getContext(db);
      const [entries, shifts, rules] = await Promise.all([
        db
          .from('time_entry_details')
          .select(ENTRY_COLUMNS)
          .eq('user_id', id)
          .or(`work_date.eq.${today},clock_out.is.null`)
          .order('clock_in'),
        db
          .from('shift_details')
          .select(SHIFT_COLUMNS)
          .eq('user_id', id)
          .eq('work_date', today)
          .is('cancelled_at', null)
          .order('planned_start'),
        db
          .from('break_rules')
          .select('minWorkMinutes:min_work_minutes, requiredBreakMinutes:required_break_minutes')
          .order('min_work_minutes'),
      ]);
      const all = await withBreaks(db, unwrap(entries));
      return {
        serverTime: now,
        openEntry: all.find((entry) => !entry.clockOut) ?? null,
        todayShifts: unwrap(shifts).map(withAvatar),
        todayEntries: all.filter((entry) => entry.workDate === today),
        breakRules: unwrap(rules),
      };
    },
  );

  app.post(
    '/time-entries/clock-in',
    {
      onRequest: authenticate,
      schema: {
        tags,
        summary: "Clock in now, linked to today's shift",
        response: { 201: entrySchema, ...errorResponses },
      },
    },
    async (request, reply) => {
      const { db } = userOf(request);
      return reply.code(201).send(await getEntry(db, unwrap(await db.rpc('clock_in'))));
    },
  );

  app.post(
    '/time-entries/clock-out',
    {
      onRequest: authenticate,
      schema: {
        tags,
        summary: 'Clock out now. Ends a running break and applies the break rules',
        response: { 200: entrySchema, ...errorResponses },
      },
    },
    async (request) => {
      const { db } = userOf(request);
      return getEntry(db, unwrap(await db.rpc('clock_out')));
    },
  );

  app.post(
    '/time-entries/:id/breaks',
    {
      onRequest: authenticate,
      schema: {
        tags: ['Breaks'],
        summary: 'Start a break on the open entry',
        params: idParams,
        response: { 201: breakSchema, ...errorResponses },
      },
    },
    async (request, reply) => {
      const { db } = userOf(request);
      const id = unwrap(await db.rpc('start_break', { p_entry: request.params.id }));
      return reply.code(201).send(await getBreak(db, id));
    },
  );

  app.patch(
    '/breaks/:id/end',
    {
      onRequest: authenticate,
      schema: {
        tags: ['Breaks'],
        summary: 'End the running break',
        params: idParams,
        response: { 200: breakSchema, ...errorResponses },
      },
    },
    async (request) => {
      const { db } = userOf(request);
      return getBreak(db, unwrap(await db.rpc('end_break', { p_break: request.params.id })));
    },
  );

  app.get(
    '/time-entries/my',
    {
      onRequest: authenticate,
      schema: {
        tags,
        summary: 'My entries, newest first',
        querystring: pagination.extend(dateRange.shape).refine(validRange, rangeMessage),
        response: { 200: entryPage, ...errorResponses },
      },
    },
    async (request) => {
      const { db, id } = userOf(request);
      return listEntries(db, { ...request.query, userId: id });
    },
  );

  app.get(
    '/time-entries',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'All entries, filtered by employee, dates and status',
        querystring: pagination
          .extend(dateRange.shape)
          .extend({ employeeId: z.uuid().optional(), status: entryStatus.optional() })
          .refine(validRange, rangeMessage),
        response: { 200: entryPage, ...errorResponses },
      },
    },
    async (request) => {
      const { employeeId, ...filter } = request.query;
      return listEntries(userOf(request).db, { ...filter, userId: employeeId });
    },
  );

  app.patch(
    '/time-entries/:id',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'Correct the times. A note is required',
        params: idParams,
        body: z
          .object({
            clockIn: timestamp,
            clockOut: timestamp,
            note: z.string().trim().min(3, 'Say why the times change (at least 3 characters)').max(500),
          })
          .refine(({ clockIn, clockOut }) => Date.parse(clockOut) > Date.parse(clockIn), 'Clock-out must be after clock-in'),
        response: { 200: entrySchema, ...errorResponses },
      },
    },
    async (request) => {
      const { db } = userOf(request);
      const { clockIn, clockOut, note } = request.body;
      const id = unwrap(
        await db.rpc('correct_time_entry', {
          p_entry: request.params.id,
          p_clock_in: clockIn,
          p_clock_out: clockOut,
          p_note: note,
        }),
      );
      return getEntry(db, id);
    },
  );

  app.patch(
    '/time-entries/:id/approve',
    {
      onRequest: requireManager,
      schema: { tags, summary: 'Approve an entry', params: idParams, response: { 200: entrySchema, ...errorResponses } },
    },
    async (request) => {
      const { db } = userOf(request);
      return getEntry(db, unwrap(await db.rpc('approve_time_entry', { p_entry: request.params.id })));
    },
  );
};
