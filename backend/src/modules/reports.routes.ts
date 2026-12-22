import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponses, reportQuery, reportSchema } from '../lib/schemas.js';
import { requireManager, userOf } from '../plugins/auth.js';
import { buildReport, getReportRows, toCsv } from './reports.service.js';

const tags = ['Reports'];
const LINK_SECONDS = 600;

export const reportRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/reports/summary',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'Hours per day, week or month, with overtime and late arrivals',
        querystring: reportQuery,
        response: { 200: reportSchema, ...errorResponses },
      },
    },
    async (request) => buildReport(request.query, await getReportRows(userOf(request).db, request.query)),
  );

  app.get(
    '/reports/export',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'The same report as a CSV download. A copy is kept in Supabase Storage',
        querystring: reportQuery,
      },
    },
    async (request, reply) => {
      const { db } = userOf(request);
      const { from, to, period } = request.query;
      const csv = toCsv(await getReportRows(db, request.query), period);

      const stamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z').replaceAll(':', '-');
      const { error } = await db.storage
        .from('exports')
        .upload(`time-report_${from}_${to}_by-${period}_${stamp}.csv`, Buffer.from(csv), { contentType: 'text/csv' });
      // The person still gets the file when only the archive copy fails.
      if (error) request.log.error({ err: error }, 'Export was not archived');

      return reply
        .type('text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="time-report_${from}_${to}_by-${period}.csv"`)
        .send(csv);
    },
  );

  app.get(
    '/reports/exports',
    {
      onRequest: requireManager,
      schema: {
        tags,
        summary: 'The latest saved exports, with download links that work for 10 minutes',
        response: {
          200: z.array(z.object({ name: z.string(), createdAt: z.string(), url: z.string() })),
          ...errorResponses,
        },
      },
    },
    async (request) => {
      const bucket = userOf(request).db.storage.from('exports');
      const files = await bucket.list('', { limit: 5, sortBy: { column: 'created_at', order: 'desc' } });
      if (files.error) throw files.error;
      if (files.data.length === 0) return [];
      const links = await bucket.createSignedUrls(files.data.map((file) => file.name), LINK_SECONDS, { download: true });
      if (links.error) throw links.error;
      return files.data.flatMap((file, index) => {
        const url = links.data[index]?.signedUrl;
        return url ? [{ name: file.name, createdAt: file.created_at ?? '', url }] : [];
      });
    },
  );
};
