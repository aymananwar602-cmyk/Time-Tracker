import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { setTimeZone } from '../lib/time';
import type { Me } from '../types';

interface AuthState {
  /** `undefined` while the saved session is being read. */
  session: Session | null | undefined;
  me: Me | undefined;
  error: Error | null;
  retry(): void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const client = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_OUT') client.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  const { data: me, error, refetch } = useQuery({
    queryKey: ['me', session?.user.id],
    queryFn: async () => {
      const result = await api.get<Me>('/auth/me');
      setTimeZone(result.timezone);
      return result;
    },
    enabled: Boolean(session),
    staleTime: Infinity,
  });

  return (
    <AuthContext value={{ session, me: session ? me : undefined, error, retry: () => void refetch() }}>
      {children}
    </AuthContext>
  );
}

export function useAuth(): AuthState {
  const value = use(AuthContext);
  if (!value) throw new Error('useAuth needs an AuthProvider');
  return value;
}
