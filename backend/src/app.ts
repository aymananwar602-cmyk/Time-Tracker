import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { env } from './config/env.js';
import { authRoutes } from './modules/auth.routes.js';
import { dashboardRoutes } from './modules/dashboard.routes.js';
import { employeeRoutes } from './modules/employees.routes.js';
import { reportRoutes } from './modules/reports.routes.js';
import { shiftRoutes } from './modules/shifts.routes.js';
import { timeEntryRoutes } from './modules/time-entries.routes.js';
import { authPlugin } from './plugins/auth.js';
import { errorsPlugin } from './plugins/errors.js';

export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(errorsPlugin);
  await app.register(helmet, { crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH'],
    exposedHeaders: ['content-disposition'],
  });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  await app.register(multipart, { limits: { files: 1, fileSize: 3 * 1024 * 1024 } });
  await app.register(swagger, {
    openapi: {
      info: { title: 'Time Tracker API', version: '1.0.0' },
      components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
      security: [{ bearer: [] }],
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });
  await app.register(authPlugin);

  app.get('/health', { schema: { hide: true } }, async () => ({ status: 'ok' }));

  await app.register(authRoutes);
  await app.register(shiftRoutes);
  await app.register(timeEntryRoutes);
  await app.register(reportRoutes);
  await app.register(dashboardRoutes);
  await app.register(employeeRoutes);

  return app;
}
