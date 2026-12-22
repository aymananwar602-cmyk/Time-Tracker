import { describe, expect, it } from 'vitest';
import { breakAdvice, workedMs, workPieces } from '@/lib/clock';
import { duration, stopwatch, weekTitle } from '@/lib/time';

const rules = [
  { minWorkMinutes: 360, requiredBreakMinutes: 30 },
  { minWorkMinutes: 540, requiredBreakMinutes: 45 },
];
const at = (time: string) => Date.parse(`2026-12-21T${time}:00Z`);
const iso = (time: string) => new Date(at(time)).toISOString();
const entry = (breaks: [string, string | null][] = []) => ({
  clockIn: iso('08:00'),
  clockOut: null,
  breaks: breaks.map(([start, end], index) => ({ id: String(index), startAt: iso(start), endAt: end && iso(end) })),
});

describe('working time', () => {
  it('stands still during a break', () => {
    const paused = entry([['10:00', null]]);
    expect(workedMs(paused, at('10:05'))).toBe(2 * 3_600_000);
    expect(workedMs(paused, at('10:40'))).toBe(2 * 3_600_000);
    expect(workPieces(paused, at('10:40'))).toEqual([[at('08:00'), at('10:00')]]);
  });

  it('is split by breaks', () => {
    expect(workPieces(entry([['10:00', '10:30']]), at('12:00'))).toEqual([
      [at('08:00'), at('10:00')],
      [at('10:30'), at('12:00')],
    ]);
  });
});

describe('break rules', () => {
  it('warns before the limit', () => {
    expect(breakAdvice(entry(), rules, at('12:00')).state).toBe('ok');
    expect(breakAdvice(entry(), rules, at('13:20'))).toMatchObject({ state: 'soon', dueAt: at('14:00') });
  });

  it('takes off only the time beyond the limit', () => {
    expect(breakAdvice(entry(), rules, at('14:00')).state).toBe('soon');
    expect(breakAdvice(entry(), rules, at('14:10'))).toMatchObject({ state: 'missing', deductedMinutes: 10 });
    expect(breakAdvice(entry(), rules, at('15:30'))).toMatchObject({ state: 'missing', deductedMinutes: 30 });
    expect(breakAdvice(entry(), rules, at('18:00'))).toMatchObject({ requiredMinutes: 45, deductedMinutes: 45 });
  });

  it('is content once the break was long enough', () => {
    expect(breakAdvice(entry([['12:00', '12:30']]), rules, at('15:00'))).toMatchObject({ state: 'ok', requiredMinutes: 45 });
    expect(breakAdvice(entry([['12:00', '12:45']]), rules, at('20:00')).state).toBe('ok');
  });
});

describe('formats', () => {
  it('shows durations and clocks', () => {
    expect(duration(485)).toBe('8h 05m');
    expect(stopwatch(14_852_000)).toBe('04:07:32');
    expect(stopwatch(-5)).toBe('00:00:00');
  });
  it('names weeks', () => {
    expect(weekTitle('2026-12-20', '2026-12-21')).toBe('This week');
    expect(weekTitle('2026-12-06', '2026-12-21')).toBe('6 to 12 Dec');
    expect(weekTitle('2026-11-29', '2026-12-21')).toBe('29 Nov to 5 Dec');
  });
});
