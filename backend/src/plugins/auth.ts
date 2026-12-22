import type { FastifyRequest, onRequestAsyncHookHandler } from 'fastify';
import fp from 'fastify-plugin';
import { AppError } from '../lib/errors.js';
import { createUserDb, tokenVerifier, type Db } from '../lib/supabase.js';
import type { UserRole } from '../types/database.js';

export interface CurrentUser {
  id: string;
  email: string;
  role: UserRole;
  /** Database client that runs as this user, with row level security. */
  db: Db;
}

declare module 'fastify' {
  interface FastifyRequest {
    currentUser: CurrentUser | null;
  }
}

/** onRequest hook for any signed-in user. It runs before validation, so strangers learn nothing about a route. */
export const authenticate: onRequestAsyncHookHandler = async (request) => {
  const token = /^Bearer (.+)$/i.exec(request.headers.authorization ?? '')?.[1];
  if (!token) throw new AppError(401, 'Sign in to continue');

  // Checks the signature (locally with the project's public key) and the expiry.
  const { data } = await tokenVerifier.auth.getClaims(token).catch(() => ({ data: null }));
  if (!data?.claims.sub) throw new AppError(401, 'Your session has expired. Sign in again.');

  // Only the server can write app_metadata. Anything unexpected counts as employee.
  const role: unknown = data.claims.app_metadata?.role;
  request.currentUser = {
    id: data.claims.sub,
    email: data.claims.email ?? '',
    role: role === 'admin' || role === 'manager' ? role : 'employee',
    db: createUserDb(token),
  };
};

const checkManager: onRequestAsyncHookHandler = async (request) => {
  if (userOf(request).role === 'employee') throw new AppError(403, 'Only managers and admins can do this');
};

/** onRequest hook for the "admin only" routes of the brief: admins and managers. */
export const requireManager = [authenticate, checkManager];

/** The signed-in user. Only for routes guarded by `authenticate` or `requireManager`. */
export function userOf(request: FastifyRequest): CurrentUser {
  if (!request.currentUser) throw new AppError(401, 'Sign in to continue');
  return request.currentUser;
}

export const authPlugin = fp(async (app) => {
  app.decorateRequest('currentUser', null);
});
