import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/**
 * Reloads what is on screen as soon as anyone clocks in, takes a break or gets a shift. Only the
 * fact that something changed is used. The numbers always come from the API.
 */
export function useLiveUpdates(): boolean {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      // Clocking out changes two tables at once. One reload is enough.
      clearTimeout(timer);
      timer = setTimeout(() => {
        for (const key of ['dashboard', 'entries', 'shifts', 'report']) void client.invalidateQueries({ queryKey: [key] });
      }, 250);
    };

    const channel = supabase.channel('time-tracker');
    for (const table of ['time_entries', 'breaks', 'shifts']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, reload);
    }
    channel.subscribe((status) => {
      setConnected(status === 'SUBSCRIBED');
      if (status === 'SUBSCRIBED') reload();
    });
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [client]);

  return connected;
}

/** The current time, for running clocks. */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
