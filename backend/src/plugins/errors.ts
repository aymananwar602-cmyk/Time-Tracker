import fp from 'fastify-plugin';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError, errorBody } from '../lib/errors.js';

/** Every failure leaves the API as { statusCode, error, message }. */
export const errorsPlugin = fp(async (app) => {
  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send(errorBody(404, `No route for ${request.method} ${request.url.split('?')[0]}`)),
  );

  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      const message = error.validation
        .map((issue) => {
          const field = issue.instancePath.split('/').filter(Boolean).join('.');
          return field ? `${field}: ${issue.message}` : issue.message;
        })
        .join('; ');
      return reply.code(400).send(errorBody(400, message));
    }

    const statusCode = error.statusCode ?? 500;
    if (error instanceof AppError && statusCode === 503) {
      request.log.warn({ err: error }, 'Supabase could not be reached');
      return reply.code(503).send(errorBody(503, error.message));
    }
    if (statusCode < 500) return reply.code(statusCode).send(errorBody(statusCode, error.message));

    request.log.error(error);
    return reply.code(500).send(errorBody(500, 'Something went wrong on our side. Try again.'));
  });
});
