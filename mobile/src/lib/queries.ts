import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { photoForm } from './photo-form';
import { ApiError, request, type RequestOptions } from './request';
import { useSession } from './session';
import type { Break, ClockState, EntryPage, Me, Shift, TimeEntry } from './types';

/** `request` as the signed-in person. A rejected token signs them out. */
function useApi() {
  const { session, expire } = useSession();
  const token = session?.token;
  return useCallback(
    async <T>(path: string, options?: RequestOptions): Promise<T> => {
      try {
        return await request<T>(path, { ...options, token });
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 401) void expire();
        throw error;
      }
    },
    [token, expire],
  );
}

/** The time clock, plus how far this phone's clock is off the server's. */
export function useClock() {
  const api = useApi();
  return useQuery({
    queryKey: ['clock'],
    queryFn: async () => {
      const state = await api<ClockState>('/time-entries/current');
      return { ...state, offset: Date.parse(state.serverTime) - Date.now() };
    },
    refetchInterval: 60_000,
  });
}

export function useMyShifts() {
  const api = useApi();
  return useQuery({ queryKey: ['shifts'], queryFn: () => api<Shift[]>('/shifts/my') });
}

const HISTORY_PAGE = 40;

export function useHistory() {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: ['history'],
    queryFn: ({ pageParam }) => api<EntryPage>(`/time-entries/my?page=${pageParam}&pageSize=${HISTORY_PAGE}`),
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) => (page * pageSize < total ? page + 1 : undefined),
  });
}

/** Clocking and breaks. The screen changes after the server has recorded the time, never before. */
export function useClockAction() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      action: { type: 'clock-in' } | { type: 'clock-out' } | { type: 'start-break'; entryId: string } | { type: 'end-break'; breakId: string },
    ): Promise<TimeEntry | Break> => {
      switch (action.type) {
        case 'clock-in':
          return api<TimeEntry>('/time-entries/clock-in', { method: 'POST' });
        case 'clock-out':
          return api<TimeEntry>('/time-entries/clock-out', { method: 'POST' });
        case 'start-break':
          return api<Break>(`/time-entries/${action.entryId}/breaks`, { method: 'POST' });
        case 'end-break':
          return api<Break>(`/breaks/${action.breakId}/end`, { method: 'PATCH' });
      }
    },
    // Also after a failure: "already clocked in" means that this screen is out of date.
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: ['clock'] }), client.invalidateQueries({ queryKey: ['history'] })]),
  });
}

export function useUploadAvatar() {
  const api = useApi();
  const { updateMe } = useSession();
  return useMutation({
    mutationFn: async (uri: string) => api<Me>('/auth/me/avatar', { method: 'POST', form: await photoForm(uri) }),
    onSuccess: updateMe,
  });
}

/** Pull to refresh, and a silent reload each time the tab opens again. */
export function useRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) first.current = false;
      else void refetch();
    }, [refetch]),
  );
  return {
    refreshing,
    onRefresh: () => {
      setRefreshing(true);
      void refetch().finally(() => setRefreshing(false));
    },
  };
}
