import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { addDays, weekStart } from '../lib/dates.js';
import { unwrap } from '../lib/errors.js';
import { getContext, getShift, SHIFT_COLUMNS, withAvatar } from '../lib/queries.js';
import { dateOnly, errorResponses, idParams, shiftSchema, timestamp } from '../lib/schemas.js';
import { authenticate, requireManager, userOf } from '../plugins/auth.js';

const location = z.string().trim().min(2).max(80);
const tags = ['Shifts'];

export const shiftRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/shifts/my',
    {
      onRequest: authenticate,
      schema: {
        tags,
        summary: 'My planned shifts. Without dates: the next four weeks',
        querystring: z
          .object({ from: dateOnly.optional(), to: dateOnly.optional() })
          .refine(({ from, to }) => !from || !to || from <= to, 'The start date must be before the end date'),
        response: { 200: z.array(shiftSchema), ...errorResponses },
      },
    },
    async (request) => {
      const { db, id } = userOf(request);
      const from = request.query.from ?? (await getContext(db)).today;
      const rows = unwrap(
        await db
          .from('shift_details')
          .select(SHIFT_COLUMNS)
          .eq('user_id', id)
          .gte('work_date', from)
          .lte('work_date', request.query.to ?? addDays(from, 28))
          .order('planned_start'),
      );
      return rows.map(withAvatar);
    },
  );

  app.get(
    '/shifts',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'All shifts of one week, Sunday to Saturday',
        querystring: z.object({
          week: dateOnly.optional().describe('Any day of the week. Default: this week'),
          employeeId: z.uuid().optional(),
        }),
        response: { 200: z.array(shiftSchema), ...errorResponses },
      },
    },
    async (request) => {
      const { db } = userOf(request);
      const { week, employeeId } = request.query;
      const from = weekStart(week ?? (await getContext(db)).today);
      let query = db
        .from('shift_details')
        .select(SHIFT_COLUMNS)
        .gte('work_date', from)
        .lte('work_date', addDays(from, 6))
        .order('planned_start');
      if (employeeId) query = query.eq('user_id', employeeId);
      return unwrap(await query).map(withAvatar);
    },
  );

  app.post(
    '/shifts',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'Plan a shift',
        body: z.object({ userId: z.uuid(), plannedStart: timestamp, plannedEnd: timestamp, location }),
        response: { 201: shiftSchema, ...errorResponses },
      },
    },
    async (request, reply) => {
      const { db } = userOf(request);
      const { userId, plannedStart, plannedEnd, location: place } = request.body;
      const { id } = unwrap(
        await db
          .from('shifts')
          .insert({ user_id: userId, planned_start: plannedStart, planned_end: plannedEnd, location: place })
          .select('id')
          .single(),
      );
      return reply.code(201).send(await getShift(db, id));
    },
  );

  app.patch(
    '/shifts/:id',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'Change, cancel or restore a shift',
        params: idParams,
        body: z
          .object({
            userId: z.uuid(),
            plannedStart: timestamp,
            plannedEnd: timestamp,
            location,
            cancelled: z.boolean(),
          })
          .partial()
          .refine((body) => Object.keys(body).length > 0, 'Send at least one change'),
        response: { 200: shiftSchema, ...errorResponses },
      },
    },
    async (request) => {
      const { db } = userOf(request);
      const { userId, plannedStart, plannedEnd, location: place, cancelled } = request.body;
      const { id } = unwrap(
        await db
          .from('shifts')
          .update({
            user_id: userId,
            planned_start: plannedStart,
            planned_end: plannedEnd,
            location: place,
            cancelled_at: cancelled === undefined ? undefined : cancelled ? new Date().toISOString() : null,
          })
          .eq('id', request.params.id)
          .select('id')
          .maybeSingle(),
      );
      return getShift(db, id);
    },
  );
};
