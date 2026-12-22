import { useEffect, useState } from 'react';

/** Server time, updated on every tick, whatever this phone's own clock says. */
export function useNow(offset: number, everyMs = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now + offset;
}
