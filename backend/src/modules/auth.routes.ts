import { randomUUID } from 'node:crypto';
import type { AuthError, Session } from '@supabase/supabase-js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError, unwrap } from '../lib/errors.js';
import { getContext } from '../lib/queries.js';
import { errorResponses, meSchema, sessionSchema } from '../lib/schemas.js';
import { avatarUrl, createAuthClient } from '../lib/supabase.js';
import { authenticate, userOf, type CurrentUser } from '../plugins/auth.js';

const email = z.email('Enter a valid email address').trim().toLowerCase();
/** The same rule as the app and the dashboard: 8 to 72 characters, with a letter and a digit. */
export const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/\p{L}/u, 'Use at least one letter')
  .regex(/\d/, 'Use at least one digit');

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** The type that the file's first bytes prove, so a renamed HTML or script file is never stored as a photo. */
export function sniffImage(bytes: Buffer): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/** Fewer attempts than other routes, because these can be used to guess passwords or send mail. */
const strictLimit = { rateLimit: { max: 10, timeWindow: '1 minute' } };

const toSession = (session: Session) => ({
  accessToken: session.access_token,
  refreshToken: session.refresh_token,
  expiresAt: session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in,
});

function rejectUnlessClientError(error: AuthError): never {
  if (error.status === 429) throw new AppError(429, 'Too many attempts. Wait a few minutes and try again.');
  if (!error.status || error.status >= 500) throw error;
  throw new AppError(error.status === 422 ? 400 : error.status, error.message);
}

async function getMe({ db, id, email: address }: CurrentUser) {
  const [profile, context] = await Promise.all([
    db.from('profiles').select('id, name, role, weekly_target_hours, avatar_path').eq('id', id).maybeSingle(),
    getContext(db),
  ]);
  const { weekly_target_hours, avatar_path, ...rest } = unwrap(profile);
  return {
    ...rest,
    email: address,
    weeklyTargetHours: weekly_target_hours,
    avatarUrl: avatarUrl(avatar_path),
    timezone: context.timezone,
  };
}

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/auth/register',
    {
      config: strictLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Create an employee account',
        body: z.object({ name: z.string().trim().min(2).max(80), email, password: newPassword }),
        response: { 201: z.object({ session: sessionSchema.nullable(), message: z.string() }), ...errorResponses },
      },
    },
    async ({ body }, reply) => {
      const { data, error } = await createAuthClient().auth.signUp({
        email: body.email,
        password: body.password,
        options: { data: { name: body.name } },
      });
      if (error?.code === 'user_already_exists') {
        throw new AppError(409, 'There is already an account with this email. Sign in instead.');
      }
      if (error) rejectUnlessClientError(error);

      // Without a session the project asks people to confirm their email first.
      return reply.code(201).send({
        session: data.session && toSession(data.session),
        message: data.session ? 'Account created' : 'Check your inbox and confirm your email, then sign in.',
      });
    },
  );

  app.post(
    '/auth/login',
    {
      config: strictLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Sign in and get a JWT',
        body: z.object({ email, password: z.string().min(1, 'Enter your password') }),
        response: { 200: z.object({ session: sessionSchema }), ...errorResponses },
      },
    },
    async ({ body }) => {
      const { data, error } = await createAuthClient().auth.signInWithPassword(body);
      if (error?.code === 'invalid_credentials') throw new AppError(401, 'Email or password is incorrect');
      if (error?.code === 'email_not_confirmed') {
        throw new AppError(403, 'Confirm your email first. The link is in your inbox.');
      }
      if (error) rejectUnlessClientError(error);
      return { session: toSession(data.session!) };
    },
  );

  app.post(
    '/auth/refresh',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['Auth'],
        summary: 'Swap a refresh token for a new session, so the app stays signed in for a whole working day',
        body: z.object({ refreshToken: z.string().min(8).max(512) }),
        response: { 200: z.object({ session: sessionSchema }), ...errorResponses },
      },
    },
    async ({ body }) => {
      const { data, error } = await createAuthClient().auth.refreshSession({ refresh_token: body.refreshToken });
      // An unknown, used or revoked token: the person has to sign in again.
      if (error && (!error.status || error.status < 500) && error.status !== 429) {
        throw new AppError(401, 'Your session has expired. Sign in again.');
      }
      if (error) rejectUnlessClientError(error);
      if (!data.session) throw new AppError(401, 'Your session has expired. Sign in again.');
      return { session: toSession(data.session) };
    },
  );

  app.post(
    '/auth/forgot-password',
    {
      config: strictLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Send a password reset email',
        body: z.object({ email }),
        response: { 200: z.object({ message: z.string() }), ...errorResponses },
      },
    },
    async ({ body, log }) => {
      const { error } = await createAuthClient().auth.resetPasswordForEmail(body.email, {
        redirectTo: env.PASSWORD_RESET_REDIRECT_URL,
      });
      if (error?.status === 429) rejectUnlessClientError(error);
      if (error) log.warn({ code: error.code }, 'Password reset email was not sent');
      // The same answer for every address, so nobody can find out who has an account.
      return { message: 'If this email has an account, a reset link is on its way.' };
    },
  );

  app.get(
    '/auth/me',
    {
      onRequest: authenticate,
      schema: { tags: ['Auth'], summary: 'Current user and role', response: { 200: meSchema, ...errorResponses } },
    },
    async (request) => getMe(userOf(request)),
  );

  app.post(
    '/auth/me/avatar',
    {
      onRequest: authenticate,
      schema: {
        tags: ['Auth'],
        summary: 'Upload a profile photo (multipart, JPEG, PNG or WebP up to 3 MB)',
        response: { 200: meSchema, ...errorResponses },
      },
    },
    async (request) => {
      const user = userOf(request);
      const file = await request.file();
      const extension = file && IMAGE_TYPES[file.mimetype];
      if (!file || !extension) throw new AppError(400, 'Send a JPEG, PNG or WebP image');
      const content = await file.toBuffer();
      if (sniffImage(content) !== file.mimetype) throw new AppError(400, 'Send a JPEG, PNG or WebP image');

      const { avatar_path: previous } = unwrap(
        await user.db.from('profiles').select('avatar_path').eq('id', user.id).maybeSingle(),
      );
      const path = `${user.id}/${randomUUID()}.${extension}`;
      const { error } = await user.db.storage.from('avatars').upload(path, content, { contentType: file.mimetype });
      if (error) throw error;
      unwrap(await user.db.from('profiles').update({ avatar_path: path }).eq('id', user.id).select('id').single());
      if (previous) await user.db.storage.from('avatars').remove([previous]);
      return getMe(user);
    },
  );
};
