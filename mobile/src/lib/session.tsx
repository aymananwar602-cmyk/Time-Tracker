import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, request } from './request';
import { secureStorage } from './secure-storage';
import { setTimeZone } from './time';
import type { Me } from './types';

const KEY = 'session';
const REFRESH_EARLY_MS = 60_000;

interface Session {
  token: string;
  /** Swapped for a new token shortly before it expires, so a whole working day needs one sign-in. */
  refreshToken?: string;
  /** Unix time in seconds, from the JWT. */
  expiresAt: number;
  me: Me;
}

type TokenResponse = { session: { accessToken: string; refreshToken: string; expiresAt: number } | null };

interface SessionState {
  loading: boolean;
  session: Session | null;
  /** Why the person is back at the sign-in screen, if it was not their own choice. */
  notice: string | null;
  signIn(email: string, password: string): Promise<void>;
  /** Returns false when the email has to be confirmed first. */
  register(name: string, email: string, password: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** For when the server no longer accepts the token. */
  expire(): Promise<void>;
  updateMe(me: Me): Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const save = useCallback(async (next: Session) => {
    await secureStorage.set(KEY, JSON.stringify(next));
    setTimeZone(next.me.timezone);
    setSession(next);
  }, []);

  useEffect(() => {
    secureStorage
      .get(KEY)
      .then((saved) => {
        const restored = saved ? (JSON.parse(saved) as Session) : null;
        if (restored) setTimeZone(restored.me.timezone);
        setSession(restored);
      })
      .catch(() => setSession(null)) // unreadable after a device restore, so start clean
      .finally(() => setLoading(false));
  }, []);

  const end = useCallback(async (reason: string | null) => {
    await secureStorage.remove(KEY);
    setNotice(reason);
    setSession(null);
  }, []);

  const start = useCallback(
    async ({ session: tokens }: TokenResponse) => {
      if (!tokens) return false;
      const me = await request<Me>('/auth/me', { token: tokens.accessToken });
      setNotice(null);
      await save({ token: tokens.accessToken, refreshToken: tokens.refreshToken, expiresAt: tokens.expiresAt, me });
      return true;
    },
    [save],
  );

  const expire = useCallback(() => end('Your session has expired. Sign in again to go on.'), [end]);

  // A minute before the JWT expires it is swapped for a new one. Without a connection this is tried
  // again every 30 seconds. Only when the server refuses the refresh token, or the JWT has expired
  // meanwhile, is the person signed out. The clock keeps running on the server either way.
  const expiresAt = session?.expiresAt;
  const refreshToken = session?.refreshToken;
  useEffect(() => {
    if (!expiresAt || !session) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      if (!refreshToken) return void expire();
      try {
        const { session: tokens } = await request<TokenResponse>('/auth/refresh', { method: 'POST', body: { refreshToken } });
        if (!cancelled && tokens) {
          await save({ ...session, token: tokens.accessToken, refreshToken: tokens.refreshToken, expiresAt: tokens.expiresAt });
        }
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError || Date.now() >= expiresAt * 1000) return void expire();
        timer = setTimeout(() => void refresh(), 30_000);
      }
    };
    const left = expiresAt * 1000 - Date.now() - (refreshToken ? REFRESH_EARLY_MS : 0);
    timer = setTimeout(() => void refresh(), Math.min(Math.max(left, 0), 2 ** 31 - 1));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // The session object changes with every save. Only a new token needs a new timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt, refreshToken, expire, save]);

  const value = useMemo<SessionState>(
    () => ({
      loading,
      session,
      notice,
      async signIn(email, password) {
        await start(await request<TokenResponse>('/auth/login', { method: 'POST', body: { email, password } }));
      },
      async register(name, email, password) {
        return start(await request<TokenResponse>('/auth/register', { method: 'POST', body: { name, email, password } }));
      },
      signOut: () => end(null),
      expire,
      async updateMe(me) {
        if (session) await save({ ...session, me });
      },
    }),
    [loading, session, notice, start, end, expire, save],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionState {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider');
  return value;
}

/** For screens that only exist while signed in. */
export function useMe(): Me {
  const { session } = useSession();
  if (!session) throw new Error('This screen needs a signed-in user');
  return session.me;
}
