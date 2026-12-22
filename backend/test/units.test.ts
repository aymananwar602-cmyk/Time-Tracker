import { describe, expect, it } from 'vitest';
import { addDays, weekStart } from '../src/lib/dates.js';
import { buildReport, csvCell, toCsv } from '../src/modules/reports.service.js';
import type { ReportRow } from '../src/types/database.js';

const row = (changes: Partial<ReportRow>): ReportRow => ({
  periodStart: '2026-12-13',
  userId: 'a',
  employeeName: 'Omar Hassan',
  avatarPath: null,
  entries: 1,
  pendingEntries: 0,
  workedMinutes: 480,
  plannedMinutes: 480,
  breakMinutes: 30,
  overtimeMinutes: 0,
  lateArrivals: 0,
  lateMinutes: 0,
  ...changes,
});

describe('dates', () => {
  it('starts the week on Sunday', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-20');
    expect(weekStart('2026-12-26')).toBe('2026-12-20');
    expect(weekStart('2027-01-01')).toBe('2026-12-27');
  });

  it('moves across months', () => expect(addDays('2026-12-31', 1)).toBe('2027-01-01'));
});

describe('report', () => {
  it('adds up periods, employees and totals from the same rows', () => {
    const report = buildReport({ from: '2026-12-13', to: '2026-12-26', period: 'week' }, [
      row({ overtimeMinutes: 20 }),
      row({ userId: 'b', employeeName: 'Aya', lateArrivals: 1 }),
      row({ periodStart: '2026-12-20', workedMinutes: 300 }),
    ]);
    expect(report.totals).toMatchObject({ workedMinutes: 1260, overtimeMinutes: 20, lateArrivals: 1, entries: 3 });
    expect(report.periods.map((item) => item.workedMinutes)).toEqual([960, 300]);
    expect(report.employees.map((item) => item.employeeName)).toEqual(['Aya', 'Omar Hassan']);
  });
});

describe('CSV', () => {
  it('quotes separators and defuses formulas', () => {
    expect(csvCell('Hassan, Omar')).toBe('"Hassan, Omar"');
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it('writes hours with two decimals', () => {
    expect(toCsv([row({ workedMinutes: 500 })], 'day').split('\r\n')[1]).toBe(
      '2026-12-13,Omar Hassan,8.33,8,30,0,0,0,1,0',
    );
  });
});

describe('password rule', async () => {
  const { newPassword } = await import('../src/modules/auth.routes.js');
  it('needs 8 characters, a letter and a digit', () => {
    expect(newPassword.safeParse('TimeTracker-2026').success).toBe(true);
    expect(newPassword.safeParse('ünïcode-pass-1').success).toBe(true);
    expect(newPassword.safeParse('short1').success).toBe(false);
    expect(newPassword.safeParse('no-digits-here').success).toBe(false);
    expect(newPassword.safeParse('1234567890').success).toBe(false);
    expect(newPassword.safeParse(`a1${'x'.repeat(71)}`).success).toBe(false);
  });
});

describe('image check', async () => {
  const { sniffImage } = await import('../src/modules/auth.routes.js');
  it('trusts the bytes, not the name', () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImage(Buffer.from('89504e470d0a1a0a0000', 'hex'))).toBe('image/png');
    expect(sniffImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).toBe('image/webp');
    expect(sniffImage(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });
});

describe('database errors', async () => {
  const { unwrap, AppError } = await import('../src/lib/errors.js');
  it('turn a network failure into a 503 with a readable message', () => {
    const failure = { code: '', message: 'TypeError: fetch failed', details: '', hint: '', name: 'PostgrestError' };
    try {
      unwrap({ data: null, error: failure as never });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as InstanceType<typeof AppError>).statusCode).toBe(503);
    }
  });
});

describe('resilient fetch', async () => {
  const { resilientFetch } = await import('../src/lib/supabase.js');
  const { vi } = await import('vitest');
  const failure = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: { code } });

  it('repeats a write only when it was never sent', async () => {
    const real = globalThis.fetch;
    try {
      const notSent = vi.fn().mockRejectedValueOnce(failure('UND_ERR_CONNECT_TIMEOUT')).mockResolvedValue(new Response('ok'));
      globalThis.fetch = notSent;
      expect(await (await resilientFetch('https://x.test/rpc/clock_in', { method: 'POST' })).text()).toBe('ok');
      expect(notSent).toHaveBeenCalledTimes(2);

      const dropped = vi.fn().mockRejectedValue(failure('ECONNRESET'));
      globalThis.fetch = dropped;
      await expect(resilientFetch('https://x.test/rpc/clock_in', { method: 'POST' })).rejects.toThrow('fetch failed');
      expect(dropped).toHaveBeenCalledTimes(1);

      const read = vi.fn().mockRejectedValue(failure('ECONNRESET'));
      globalThis.fetch = read;
      await expect(resilientFetch('https://x.test/rest/v1/profiles')).rejects.toThrow();
      expect(read).toHaveBeenCalledTimes(3);

      const stalled = vi.fn().mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' })).mockResolvedValue(new Response('{}'));
      globalThis.fetch = stalled;
      await resilientFetch('https://x.test/rest/v1/rpc/app_context', { method: 'POST' });
      expect(stalled).toHaveBeenCalledTimes(2);

      const stalledWrite = vi.fn().mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
      globalThis.fetch = stalledWrite;
      await expect(resilientFetch('https://x.test/rest/v1/rpc/clock_in', { method: 'POST' })).rejects.toThrow();
      expect(stalledWrite).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = real;
    }
  });
});
