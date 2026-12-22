import { STATUS_CODES } from 'node:http';
import type { PostgrestError } from '@supabase/supabase-js';

/** An error whose message is meant for the person using the app. */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export const errorBody = (statusCode: number, message: string) => ({
  statusCode,
  error: STATUS_CODES[statusCode] ?? 'Error',
  message,
});

/** Postgres constraint violations that a request can cause, in words. */
function fromDatabase({ code, message }: PostgrestError): Error {
  // The database functions raise PT404, PT409 and so on, with a readable message.
  const status = /^PT(\d{3})$/.exec(code)?.[1];
  if (status) return new AppError(Number(status), message);

  if (code === '23P01') return new AppError(409, 'This overlaps another shift of this employee');
  if (code === '23503') return new AppError(404, 'Employee not found');
  if (code === '23514' && message.includes('shifts_end_after_start')) {
    return new AppError(400, 'The shift must end after it starts');
  }
  if (code === '23514' && message.includes('shifts_max_length')) {
    return new AppError(400, 'A shift cannot be longer than 16 hours');
  }
  if (code === '42501') return new AppError(403, 'You are not allowed to do this');
  if (code === 'PGRST301' || code === 'PGRST303') return new AppError(401, 'Your session has expired. Sign in again.');
  // supabase-js reports a network failure as an error without a code.
  if (!code && /fetch failed|aborted|timeout/i.test(message)) {
    return new AppError(503, 'The database cannot be reached right now. Try again in a moment.');
  }
  return new Error(`Database error ${code}: ${message}`);
}

/** Returns the data of a Supabase query, or throws an error the API can answer with. */
export function unwrap<T>(result: { data: T; error: PostgrestError | null }): NonNullable<T> {
  if (result.error) throw fromDatabase(result.error);
  if (result.data === null || result.data === undefined) throw new AppError(404, 'Not found');
  return result.data;
}
