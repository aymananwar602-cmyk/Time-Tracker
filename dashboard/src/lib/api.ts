import { supabase } from './supabase';

const BASE = import.meta.env.VITE_API_URL;

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

async function send(path: string, method: string, body?: unknown): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${data.session?.access_token ?? ''}`,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'The server cannot be reached. Check your connection and try again.');
  }
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { message?: string } | null;
    if (response.status === 401) await supabase.auth.signOut();
    throw new ApiError(response.status, problem?.message ?? 'Something went wrong. Try again.');
  }
  return response;
}

export const api = {
  get: async <T>(path: string): Promise<T> => (await send(path, 'GET')).json(),
  post: async <T>(path: string, body?: unknown): Promise<T> => (await send(path, 'POST', body)).json(),
  patch: async <T>(path: string, body?: unknown): Promise<T> => (await send(path, 'PATCH', body)).json(),
  /** Saves a file answer under the name that the server gives it. */
  async download(path: string): Promise<string> {
    const response = await send(path, 'GET');
    const name = /filename="(.+?)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'export.csv';
    const url = URL.createObjectURL(await response.blob());
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return name;
  },
};

/** Builds a query string and leaves out empty values. */
export function query(values: Record<string, string | number | undefined | null>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, String(value));
  return params.size > 0 ? `?${params}` : '';
}
