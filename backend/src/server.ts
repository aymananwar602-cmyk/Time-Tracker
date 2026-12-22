import { buildApp } from './app.js';
import { env } from './config/env.js';

const app = await buildApp({ logger: { level: 'info' } });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ host: env.HOST, port: env.PORT });
app.log.info(`API docs: http://localhost:${env.PORT}/docs`);
