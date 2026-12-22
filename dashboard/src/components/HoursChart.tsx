import { useState, type CSSProperties } from 'react';
import { duration } from '../lib/time';

export interface HoursBar {
  key: string;
  /** Under the axis. */
  label: string;
  /** In the tooltip. */
  title: string;
  workedMinutes: number;
  overtimeMinutes: number;
}

const HEIGHT = 190;

/** Worked hours per period. The part above the planned hours sits on top in amber. */
export function HoursChart({ bars }: { bars: HoursBar[] }) {
  const [active, setActive] = useState<string | null>(null);
  const highest = Math.max(...bars.map((bar) => bar.workedMinutes), 60) / 60;
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((size) => highest / size <= 4) ?? 2000;
  const top = Math.ceil(highest / step) * step;
  const y = (minutes: number) => (minutes / 60 / top) * HEIGHT;
  const everyLabel = Math.ceil(bars.length / 16);

  return (
    <figure className="px-5 pb-5">
      <div className="flex gap-3">
        <div className="relative w-9 shrink-0 text-right text-xs text-faint" style={{ height: HEIGHT }}>
          {Array.from({ length: top / step + 1 }, (_, index) => (
            <span key={index} className="absolute right-0 translate-y-1/2" style={{ bottom: y(index * step * 60) }}>
              {index * step}h
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative flex items-end" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
            {Array.from({ length: top / step + 1 }, (_, index) => (
              <span key={index} className="absolute inset-x-0 h-px bg-line" style={{ bottom: y(index * step * 60) }} />
            ))}
            {bars.map((bar, index) => (
              <button
                key={bar.key}
                type="button"
                aria-label={`${bar.title}: ${duration(bar.workedMinutes)} worked, ${duration(bar.overtimeMinutes)} overtime`}
                onMouseEnter={() => setActive(bar.key)}
                onClick={() => setActive(active === bar.key ? null : bar.key)}
                onFocus={() => setActive(bar.key)}
                onBlur={() => setActive(null)}
                className="relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end rounded-md hover:bg-well"
              >
                {/* The whole bar grows from the axis, and changes height smoothly when the data changes. */}
                <span className="bar-grow flex w-3/5 max-w-7 flex-col items-stretch" style={{ '--delay': `${Math.min(index, 20) * 28}ms` } as CSSProperties}>
                  {bar.overtimeMinutes > 0 && (
                    <span className="mb-0.5 rounded-t bg-over transition-[height] duration-500 ease-out" style={{ height: Math.max(y(bar.overtimeMinutes), 2) }} />
                  )}
                  <span
                    className={`bg-done transition-[height,filter] duration-500 ease-out ${bar.overtimeMinutes > 0 ? '' : 'rounded-t'} ${active === bar.key ? 'brightness-110' : ''}`}
                    style={{ height: y(bar.workedMinutes - bar.overtimeMinutes) }}
                  />
                </span>
                {active === bar.key && (
                  <span
                    className={`enter pointer-events-none absolute bottom-full z-10 mb-1 rounded-xl border border-line bg-raised px-3 py-2 text-left text-xs whitespace-nowrap shadow-xl ${
                      index < bars.length / 4 ? 'left-0' : index > (bars.length * 3) / 4 ? 'right-0' : 'left-1/2 -translate-x-1/2'
                    }`}
                    style={{ bottom: Math.min(y(bar.workedMinutes) + 8, HEIGHT - 40) }}
                  >
                    <strong className="block">{bar.title}</strong>
                    <span className="block text-soft">{duration(bar.workedMinutes)} worked</span>
                    <span className="block text-soft">{duration(bar.overtimeMinutes)} overtime</span>
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="mt-2 flex text-center text-xs text-faint">
            {bars.map((bar, index) => (
              <span key={bar.key} className="min-w-0 flex-1 whitespace-nowrap">
                {index % everyLabel === 0 && bar.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-4 flex gap-5 text-xs text-soft">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-[3px] bg-done" /> Regular hours
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-[3px] bg-over" /> Overtime
        </span>
      </figcaption>
    </figure>
  );
}
