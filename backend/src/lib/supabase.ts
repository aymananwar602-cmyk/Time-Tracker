import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import type { Database } from '../types/database.js';

export type Db = SupabaseClient<Database>;

const stateless = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

const ATTEMPT_MS = 6_000;
/** Database functions that only read. Like GET requests they may be sent again. */
const READ_ONLY_RPC = /\/rest\/v1\/rpc\/(app_context|report_summary)(\?|$)/;
/** The connection never opened, so the request cannot have reached the database. Safe to send again. */
const NOT_SENT = new Set(['UND_ERR_CONNECT_TIMEOUT', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH']);

function canRetry(method: string, url: string, error: unknown): boolean {
  const code = (error as { cause?: { code?: string } }).cause?.code ?? '';
  if (NOT_SENT.has(code)) return true;
  // Reads may also repeat after a dropped or stalled connection, for example a stale pooled socket or a
  // network that silently drops full-size packets until the system lowers the packet size.
  const isRead = method === 'GET' || method === 'HEAD' || READ_ONLY_RPC.test(url);
  return isRead && (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || (error as Error).name === 'TimeoutError');
}

/**
 * fetch for Supabase with a time limit per attempt and up to two more attempts when that is safe.
 * Writes, such as clocking in, are repeated only when they cannot have been sent.
 */
export const resilientFetch: typeof fetch = async (input, init = {}) => {
  const method = (init.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const url = input instanceof Request ? input.url : String(input);
  for (let attempt = 1; ; attempt++) {
    const timeout = AbortSignal.timeout(ATTEMPT_MS);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      return await fetch(input, { ...init, signal });
    } catch (error) {
      if (init.signal?.aborted || attempt >= 3 || !canRetry(method, url, error)) throw error;
    }
  }
};

/** A fresh client per sign-in, so one person's session never leaks into another request. */
export const createAuthClient = (): Db =>
  createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: stateless, global: { fetch: resilientFetch } });

/** Queries run as the signed-in user, so row level security applies behind the API's own checks. */
export const createUserDb = (accessToken: string): Db =>
  createClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => accessToken,
    global: { fetch: resilientFetch },
  });

export const tokenVerifier = createAuthClient();

export const avatarUrl = (path: string | null): string | null =>
  path && `${env.SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
