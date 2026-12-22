import { existsSync } from 'node:fs';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().default(4100),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5174')
    .transform((list) => list.split(',').map((origin) => origin.trim()).filter(Boolean)),
  PASSWORD_RESET_REDIRECT_URL: z.url().default('http://localhost:5174/reset-password'),
});

const result = schema.safeParse(process.env);
if (!result.success) {
  console.error(`Check backend/.env (see .env.example):\n${z.prettifyError(result.error)}`);
  process.exit(1);
}

export const env = result.data;
