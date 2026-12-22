import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { unwrap } from '../lib/errors.js';
import { withAvatar } from '../lib/queries.js';
import { employeeSchema, errorResponses } from '../lib/schemas.js';
import { requireManager, userOf } from '../plugins/auth.js';

export const employeeRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/employees',
    {
      onRequest: requireManager,
      schema: {
        tags: ['Employees'],
        summary: 'Everyone in the company, for filters and planning',
        response: { 200: z.array(employeeSchema), ...errorResponses },
      },
    },
    async (request) => {
      const people = unwrap(
        await userOf(request)
          .db.from('profiles')
          .select('id, name, role, weeklyTargetHours:weekly_target_hours, avatarPath:avatar_path')
          .order('name'),
      );
      return people.map(withAvatar);
    },
  );
};
