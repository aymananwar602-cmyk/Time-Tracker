/**
 * Runs the API against the Supabase project in .env.
 *
 * Every write uses the accounts from /database/qa-accounts.sql (…@qa.timetracker.test), never the demo
 * accounts. Their own data is moved to a random day in the past or far future, so runs never collide and
 * nothing is deleted. The demo data is only read.
 */
import { createClient } from '@supabase/supabase-js';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const PASSWORD = 'TimeTracker-2026';
const MINUTE = 60_000;
let app: FastifyInstance;
const token = { employee: '', colleague: '', manager: '', admin: '', demoManager: '' };
const ids = { employee: '', colleague: '', manager: '' };
let refreshToken = '';

type Method = 'GET' | 'POST' | 'PATCH';
async function call(method: Method, url: string, auth?: string, body?: object) {
  const response = await app.inject({
    method,
    url,
    headers: auth ? { authorization: `Bearer ${auth}` } : {},
    ...(body && { payload: body }),
  });
  const isJson = response.headers['content-type']?.toString().includes('json');
  return { status: response.statusCode, body: isJson ? response.json() : response.body, headers: response.headers };
}

async function signIn(email: string) {
  const answer = await call('POST', '/auth/login', undefined, { email, password: PASSWORD });
  if (answer.status !== 200) {
    throw new Error(`${email} cannot sign in (${answer.status}). Run database/qa-accounts.sql in the SQL Editor first.`);
  }
  return answer.body.session as { accessToken: string; refreshToken: string; expiresAt: number };
}

const asDb = (auth: string) => createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { accessToken: async () => auth });

/** A random day between 2001 and 2014, so corrections of different runs never overlap. */
function randomPastDay(): string {
  const day = new Date(Date.UTC(2001, 0, 1) + Math.floor(Math.random() * 5000) * 86_400_000);
  return day.toISOString().slice(0, 10);
}
/** Times in UTC. Early in the day, so they fall on the same date in Cairo, winter or summer. */
const at = (day: string, time: string) => `${day}T${time}:00Z`;

async function closeOpenEntry(auth: string) {
  const open = (await call('GET', '/time-entries/current', auth)).body.openEntry;
  if (open) await call('POST', '/time-entries/clock-out', auth);
}

beforeAll(async () => {
  app = await buildApp();
  const employee = await signIn('qa-employee@qa.timetracker.test');
  token.employee = employee.accessToken;
  refreshToken = employee.refreshToken;
  token.colleague = (await signIn('qa-employee2@qa.timetracker.test')).accessToken;
  token.manager = (await signIn('qa-manager@qa.timetracker.test')).accessToken;
  token.admin = (await signIn('qa-admin@qa.timetracker.test')).accessToken;
  token.demoManager = (await signIn('manager@timetracker.test')).accessToken;
  ids.employee = (await call('GET', '/auth/me', token.employee)).body.id;
  ids.colleague = (await call('GET', '/auth/me', token.colleague)).body.id;
  ids.manager = (await call('GET', '/auth/me', token.manager)).body.id;
  await closeOpenEntry(token.employee);
  await closeOpenEntry(token.manager);
});
/**
 * Moves the QA accounts' entries of today to a random past day and approves them, so test runs never
 * show up in the demo's "who is working today" or approval list.
 */
async function parkTodaysEntries() {
  const today = (await call('GET', '/dashboard/summary', token.admin)).body.today;
  const day = randomPastDay();
  let slot = 0;
  for (const userId of [ids.employee, ids.colleague, ids.manager]) {
    const entries = (await call('GET', `/time-entries?employeeId=${userId}&from=${today}&to=${today}&pageSize=100`, token.admin)).body.items ?? [];
    for (const entry of entries.filter((item: { clockOut: string | null }) => item.clockOut)) {
      const start = new Date(Date.parse(`${day}T00:00:00Z`) + slot++ * 2 * MINUTE);
      const fix = { clockIn: start.toISOString(), clockOut: new Date(start.getTime() + MINUTE).toISOString(), note: 'Parked by the tests' };
      await call('PATCH', `/time-entries/${entry.id}`, token.admin, fix);
      await call('PATCH', `/time-entries/${entry.id}/approve`, token.admin);
    }
  }
}

afterAll(async () => {
  await closeOpenEntry(token.employee);
  await closeOpenEntry(token.colleague);
  await closeOpenEntry(token.manager);
  await parkTodaysEntries();
  await app.close();
});

describe('health', () => {
  it('answers without signing in', async () => {
    expect((await call('GET', '/health')).body).toEqual({ status: 'ok' });
  });
});

describe('auth', () => {
  it('answers every failure in the same format', async () => {
    expect((await call('GET', '/auth/me')).body).toEqual({ statusCode: 401, error: 'Unauthorized', message: 'Sign in to continue' });
    expect((await call('GET', '/auth/me', 'not-a-token')).status).toBe(401);
    expect((await call('GET', '/nothing')).body).toMatchObject({ statusCode: 404, error: 'Not Found' });
    const invalid = await call('POST', '/auth/register', undefined, { name: 'A', email: 'no', password: '1' });
    expect(invalid.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
  });

  it('rejects weak passwords at registration', async () => {
    const base = { name: 'Weak Password', email: 'weak@qa.timetracker.test' };
    const noDigit = await call('POST', '/auth/register', undefined, { ...base, password: 'onlyletters' });
    expect(noDigit).toMatchObject({ status: 400, body: { message: expect.stringContaining('digit') } });
    const noLetter = await call('POST', '/auth/register', undefined, { ...base, password: '1234567890' });
    expect(noLetter).toMatchObject({ status: 400, body: { message: expect.stringContaining('letter') } });
    const short = await call('POST', '/auth/register', undefined, { ...base, password: 'a1' });
    expect(short.body.message).toContain('8 characters');
  });

  it('rejects a wrong password and a malformed email', async () => {
    expect((await call('POST', '/auth/login', undefined, { email: 'qa-manager@qa.timetracker.test', password: 'wrong' })).status).toBe(401);
    expect((await call('POST', '/auth/login', undefined, { email: 'not-an-email', password: 'x' })).status).toBe(400);
  });

  it('answers the same for every address when a reset link is asked for', async () => {
    const unknown = await call('POST', '/auth/forgot-password', undefined, { email: 'nobody-here@qa.timetracker.test' });
    // Supabase limits reset emails per hour. Then the answer is 429, still without a hint about the address.
    expect([200, 429]).toContain(unknown.status);
    if (unknown.status === 200) expect(unknown.body.message).toContain('If this email has an account');
  });

  it('returns the role from the database', async () => {
    expect((await call('GET', '/auth/me', token.employee)).body).toMatchObject({ role: 'employee', name: 'QA Test Employee' });
    expect((await call('GET', '/auth/me', token.manager)).body).toMatchObject({ role: 'manager' });
    expect((await call('GET', '/auth/me', token.admin)).body).toMatchObject({ role: 'admin' });
    expect((await call('GET', '/auth/me', token.demoManager)).body).toMatchObject({ role: 'manager', name: 'Karim Nassar' });
  });

  it('keeps a session alive with the refresh token, and refuses a made-up one', async () => {
    const refreshed = await call('POST', '/auth/refresh', undefined, { refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.session).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String) });
    expect((await call('GET', '/auth/me', refreshed.body.session.accessToken)).body.role).toBe('employee');
    token.employee = refreshed.body.session.accessToken;
    expect((await call('POST', '/auth/refresh', undefined, { refreshToken: 'made-up-token' })).status).toBe(401);
  });
});

describe('profile photos', () => {
  const upload = (content: Buffer, type: string) => {
    const boundary = 'qa-boundary';
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="photo"\r\nContent-Type: ${type}\r\n\r\n`),
      content,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    return app.inject({
      method: 'POST',
      url: '/auth/me/avatar',
      headers: { authorization: `Bearer ${token.employee}`, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload,
    });
  };

  it('refuses a file that only claims to be an image', async () => {
    const fake = await upload(Buffer.from('<html><script>alert(1)</script></html>'), 'image/png');
    expect(fake.statusCode).toBe(400);
  });

  it('stores a real PNG in the person’s own folder', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    );
    const answer = await upload(png, 'image/png');
    expect(answer.statusCode).toBe(200);
    expect(answer.json().avatarUrl).toContain(`/avatars/${ids.employee}/`);
    // Back to initials, so the test photo never shows up in the dashboard.
    expect((await asDb(token.employee).from('profiles').update({ avatar_path: null }).eq('id', ids.employee)).error).toBeNull();
  });

  it('cannot point the photo at another person’s file', async () => {
    const attempt = await asDb(token.employee)
      .from('profiles')
      .update({ avatar_path: `${ids.colleague}/stolen.png` })
      .eq('id', ids.employee);
    expect(attempt.error).not.toBeNull();
  });
});

describe('an employee cannot', () => {
  it.each([
    ['GET', '/shifts'],
    ['GET', '/time-entries'],
    ['GET', '/employees'],
    ['GET', '/dashboard/summary'],
    ['GET', '/reports/summary?from=2026-12-01&to=2026-12-31'],
    ['GET', '/reports/export?from=2026-12-01&to=2026-12-31'],
    ['GET', '/reports/exports'],
    ['PATCH', '/time-entries/00000000-0000-4000-8000-000000000000/approve'],
    ['PATCH', '/shifts/00000000-0000-4000-8000-000000000000'],
  ] as const)('call %s %s', async (method, url) => {
    expect((await call(method, url, token.employee, method === 'PATCH' ? { location: 'Somewhere' } : undefined)).status).toBe(403);
  });

  it('go around the API and write to the database', async () => {
    const db = asDb(token.employee);
    expect((await db.from('time_entries').insert({ user_id: ids.employee, clock_in: '2026-01-01T08:00:00Z' })).error).not.toBeNull();
    expect((await db.from('profiles').update({ role: 'admin' }).eq('id', ids.employee)).error).not.toBeNull();
    const shift = { user_id: ids.employee, planned_start: '2030-01-01T08:00Z', planned_end: '2030-01-01T09:00Z', location: 'Home' };
    expect((await db.from('shifts').insert(shift)).error).not.toBeNull();
    expect((await db.rpc('approve_time_entry', { p_entry: ids.employee })).error?.code).toBe('PT403');
    expect((await db.from('profiles').select('id')).data).toEqual([{ id: ids.employee }]);
  });

  it('see or touch a colleague’s time', async () => {
    await closeOpenEntry(token.colleague);
    const entry = await call('POST', '/time-entries/clock-in', token.colleague);
    expect(entry.status).toBe(201);
    try {
      const seen = await asDb(token.employee).from('time_entries').select('id').eq('user_id', ids.colleague);
      expect(seen.data).toEqual([]);
      expect((await call('POST', `/time-entries/${entry.body.id}/breaks`, token.employee)).status).toBe(404);
      const pause = await call('POST', `/time-entries/${entry.body.id}/breaks`, token.colleague);
      expect((await call('PATCH', `/breaks/${pause.body.id}/end`, token.employee)).status).toBe(404);
    } finally {
      await call('POST', '/time-entries/clock-out', token.colleague);
    }
  });
});

describe('a working day', () => {
  let entryId: string;

  it('lets only one of many simultaneous clock-ins through', async () => {
    const answers = await Promise.all(Array.from({ length: 5 }, () => call('POST', '/time-entries/clock-in', token.employee)));
    expect(answers.filter((answer) => answer.status === 201)).toHaveLength(1);
    expect(answers.filter((answer) => answer.status === 409)).toHaveLength(4);
    entryId = answers.find((answer) => answer.status === 201)!.body.id;
    const clockIn = answers.find((answer) => answer.status === 201)!.body.clockIn;
    expect(Math.abs(Date.parse(clockIn) - Date.now())).toBeLessThan(2 * MINUTE);
    expect((await call('GET', '/time-entries/current', token.employee)).body.openEntry.id).toBe(entryId);
  });

  it('runs one break at a time, ended only by its owner', async () => {
    const starts = await Promise.all(Array.from({ length: 3 }, () => call('POST', `/time-entries/${entryId}/breaks`, token.employee)));
    expect(starts.filter((answer) => answer.status === 201)).toHaveLength(1);
    const pause = starts.find((answer) => answer.status === 201)!.body;

    expect((await call('PATCH', `/breaks/${pause.id}/end`, token.manager)).status).toBe(404);
    expect((await call('PATCH', `/breaks/${pause.id}/end`, token.employee)).body.endAt).not.toBeNull();
    expect((await call('PATCH', `/breaks/${pause.id}/end`, token.employee)).status).toBe(409);
    expect((await call('PATCH', '/breaks/not-a-uuid/end', token.employee)).status).toBe(400);
  });

  it('cannot approve a running entry', async () => {
    expect((await call('PATCH', `/time-entries/${entryId}/approve`, token.manager)).status).toBe(409);
  });

  it('clocks out once, even when asked several times at once', async () => {
    // A break that is still running ends with the clock-out.
    await call('POST', `/time-entries/${entryId}/breaks`, token.employee);
    const answers = await Promise.all(Array.from({ length: 3 }, () => call('POST', '/time-entries/clock-out', token.employee)));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    const closed = answers.find((answer) => answer.status === 200)!.body;
    expect(closed).toMatchObject({ id: entryId, status: 'pending' });
    expect(closed.breaks.every((item: { endAt: string | null }) => item.endAt)).toBe(true);

    expect((await call('POST', '/time-entries/clock-out', token.employee)).status).toBe(409);
    expect((await call('POST', `/time-entries/${entryId}/breaks`, token.employee)).status).toBe(409);
    expect((await call('GET', '/time-entries/my', token.employee)).body.items[0].id).toBe(entryId);
  });
});

describe('calculations, corrections and approvals', () => {
  const day = randomPastDay();
  let entryId: string;
  let shiftId: string;

  it('links the clock-in to today’s shift and counts a late start', async () => {
    const now = Date.now();
    const shift = await call('POST', '/shifts', token.manager, {
      userId: ids.employee,
      plannedStart: new Date(now - 30 * MINUTE).toISOString(),
      plannedEnd: new Date(now + 7 * 60 * MINUTE).toISOString(),
      location: 'QA Lab',
    });
    expect(shift.status).toBe(201);
    shiftId = shift.body.id;

    const entry = await call('POST', '/time-entries/clock-in', token.employee);
    expect(entry.status).toBe(201);
    entryId = entry.body.id;
    expect(entry.body.shiftId).toBe(shiftId);
    expect(entry.body.lateMinutes).toBeGreaterThanOrEqual(29);
    expect(entry.body.lateMinutes).toBeLessThanOrEqual(31);
    expect((await call('POST', '/time-entries/clock-out', token.employee)).status).toBe(200);
  });

  it('refuses incomplete, future, overlong and unauthorised corrections', async () => {
    const times = { clockIn: at(day, '06:00'), clockOut: at(day, '15:30') };
    const url = `/time-entries/${entryId}`;
    expect((await call('PATCH', url, token.manager, times)).status).toBe(400);
    expect((await call('PATCH', url, token.manager, { ...times, note: '  ' })).status).toBe(400);
    expect((await call('PATCH', url, token.employee, { ...times, note: 'My own fix' })).status).toBe(403);
    expect((await call('PATCH', url, token.manager, { ...times, clockOut: times.clockIn, note: 'Wrong order' })).status).toBe(400);
    const future = new Date(Date.now() + 60 * MINUTE).toISOString();
    expect((await call('PATCH', url, token.manager, { clockIn: new Date().toISOString(), clockOut: future, note: 'Future' })).status).toBe(400);
    expect((await call('PATCH', url, token.manager, { clockIn: at(day, '00:00'), clockOut: `${day}T23:59:00Z`.replace(day, nextDay(day)), note: 'Too long' })).status).toBe(400);
  });

  it('works out breaks, overtime and late arrival from the plan', async () => {
    // 9 h 30 min without a break: 30 min would be required after 6 h and 45 after 9 h. Only the time
    // beyond each limit is taken, so 30 min come off and 9 h count.
    const corrected = await call('PATCH', `/time-entries/${entryId}`, token.manager, {
      clockIn: at(day, '06:00'),
      clockOut: at(day, '15:30'),
      note: 'Forgot to clock in',
    });
    expect(corrected.body).toMatchObject({
      status: 'corrected',
      correctedByName: 'QA Test Manager',
      correctionNote: 'Forgot to clock in',
      breakMinutes: 0,
      missingBreakMinutes: 30,
      workedMinutes: 540,
    });

    // The shift moves to the same day: 05:30 to 13:30 is 8 h, 7 h 30 min after the required break.
    const moved = await call('PATCH', `/shifts/${shiftId}`, token.manager, { plannedStart: at(day, '05:30'), plannedEnd: at(day, '13:30') });
    expect(moved.body.plannedMinutes).toBe(450);

    const entry = (await call('GET', `/time-entries?employeeId=${ids.employee}&from=${day}&to=${day}`, token.manager)).body.items[0];
    expect(entry).toMatchObject({ id: entryId, targetMinutes: 450, overtimeMinutes: 90, lateMinutes: 30 });
  });

  it('reports and exports the same numbers', async () => {
    const query = `from=${day}&to=${day}&employeeId=${ids.employee}`;
    const report = (await call('GET', `/reports/summary?${query}`, token.manager)).body;
    expect(report.totals).toMatchObject({
      workedMinutes: 540,
      plannedMinutes: 450,
      overtimeMinutes: 90,
      lateArrivals: 1,
      lateMinutes: 30,
      entries: 1,
      pendingEntries: 0,
    });
    const csv = await call('GET', `/reports/export?${query}`, token.manager);
    expect(csv.headers['content-type']).toContain('text/csv');
    const lines = (csv.body as string).replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines).toEqual([
      'Date,Employee,Worked hours,Planned hours,Break minutes,Overtime hours,Late arrivals,Late minutes,Entries,Awaiting approval',
      `${day},QA Test Employee,9,7.5,0,1.5,1,30,1,0`,
    ]);
  });

  it('refuses a correction that overlaps another entry', async () => {
    const second = await call('POST', '/time-entries/clock-in', token.employee);
    await call('POST', '/time-entries/clock-out', token.employee);
    const overlap = await call('PATCH', `/time-entries/${second.body.id}`, token.manager, {
      clockIn: at(day, '10:00'),
      clockOut: at(day, '11:00'),
      note: 'Overlap test',
    });
    expect(overlap.status).toBe(409);
    // Out of the way on the day before, so the next run has a clean today.
    const parked = await call('PATCH', `/time-entries/${second.body.id}`, token.manager, {
      clockIn: at(day, '00:00'),
      clockOut: at(day, '00:30'),
      note: 'Parked by the tests',
    });
    expect(parked.status).toBe(200);
  });

  it('keeps worked shifts with their employee', async () => {
    expect((await call('PATCH', `/shifts/${shiftId}`, token.manager, { cancelled: true })).status).toBe(409);
    expect((await call('PATCH', `/shifts/${shiftId}`, token.manager, { userId: ids.colleague })).status).toBe(409);
  });

  it('is approved once, by a manager or an admin', async () => {
    expect((await call('PATCH', `/time-entries/${entryId}/approve`, token.employee)).status).toBe(403);
    expect((await call('PATCH', `/time-entries/${entryId}/approve`, token.admin)).body.status).toBe('approved');
    expect((await call('PATCH', `/time-entries/${entryId}/approve`, token.manager)).status).toBe(409);
  });

  it('never lets managers approve or correct their own time', async () => {
    const own = await call('POST', '/time-entries/clock-in', token.manager);
    expect(own.status).toBe(201);
    await call('POST', '/time-entries/clock-out', token.manager);
    expect((await call('PATCH', `/time-entries/${own.body.id}/approve`, token.manager)).status).toBe(403);
    const fix = { clockIn: at(day, '16:00'), clockOut: at(day, '17:00'), note: 'Self service' };
    expect((await call('PATCH', `/time-entries/${own.body.id}`, token.manager, fix)).status).toBe(403);
    // An admin may: this also moves the entry out of today.
    expect((await call('PATCH', `/time-entries/${own.body.id}`, token.admin, fix)).body.status).toBe('corrected');
    expect((await call('PATCH', `/time-entries/${own.body.id}/approve`, token.admin)).body.status).toBe('approved');
  });
});

function nextDay(day: string) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

describe('shift planning', () => {
  const year = 2100 + Math.floor(Math.random() * 800);
  const shift = () => ({ userId: ids.colleague, plannedStart: `${year}-03-01T07:00:00Z`, plannedEnd: `${year}-03-01T15:30:00Z`, location: 'QA Lab' });

  it('plans, changes, cancels and restores a shift', async () => {
    const created = await call('POST', '/shifts', token.manager, shift());
    expect(created).toMatchObject({ status: 201, body: { employeeName: 'QA Test Colleague', plannedMinutes: 480 } });
    expect((await call('POST', '/shifts', token.manager, shift())).status).toBe(409);
    expect((await call('POST', '/shifts', token.employee, shift())).status).toBe(403);
    expect((await call('POST', '/shifts', token.manager, { ...shift(), plannedEnd: shift().plannedStart })).status).toBe(400);
    expect((await call('POST', '/shifts', token.manager, { ...shift(), plannedEnd: `${year}-03-02T07:00:00Z` })).status).toBe(400);
    expect((await call('POST', '/shifts', token.manager, { ...shift(), location: 'X' })).status).toBe(400);
    expect((await call('POST', '/shifts', token.manager, { ...shift(), userId: '00000000-0000-4000-8000-000000000000' })).status).toBe(404);

    const url = `/shifts/${created.body.id}`;
    expect((await call('PATCH', url, token.manager, {})).status).toBe(400);
    expect((await call('PATCH', url, token.manager, { location: 'Moved' })).body.location).toBe('Moved');
    const later = await call('PATCH', url, token.manager, { plannedStart: `${year}-03-01T09:00:00Z`, plannedEnd: `${year}-03-01T13:00:00Z` });
    expect(later.body.plannedMinutes).toBe(240);
    const week = await call('GET', `/shifts?week=${year}-03-01&employeeId=${ids.colleague}`, token.manager);
    expect(week.body.map((item: { id: string }) => item.id)).toContain(created.body.id);

    expect((await call('PATCH', url, token.manager, { cancelled: true })).body.cancelledAt).not.toBeNull();
    expect((await call('PATCH', url, token.admin, { cancelled: false })).body.cancelledAt).toBeNull();
    expect((await call('PATCH', url, token.manager, { cancelled: true })).body.cancelledAt).not.toBeNull();
    expect((await call('PATCH', '/shifts/00000000-0000-4000-8000-000000000000', token.manager, { location: 'None' })).status).toBe(404);
  });

  it('shows employees only their own shifts', async () => {
    const mine = await call('GET', `/shifts/my?from=${year}-03-01&to=${year}-03-31`, token.colleague);
    expect(mine.body.length).toBeGreaterThan(0);
    expect((await call('GET', `/shifts/my?from=${year}-03-01&to=${year}-03-31`, token.employee)).body).toEqual([]);
    expect((await call('GET', '/shifts/my?from=2026-02-01&to=2026-01-01', token.employee)).status).toBe(400);
  });
});

describe('managers and admins', () => {
  it.each(['manager', 'admin'] as const)('as %s read every list', async (role) => {
    for (const url of ['/employees', '/time-entries', '/shifts', '/dashboard/summary', '/reports/exports']) {
      expect((await call('GET', url, token[role])).status).toBe(200);
    }
  });

  it('filter entries, and get an empty page past the end', async () => {
    const { body } = await call('GET', '/time-entries?status=corrected&pageSize=100', token.manager);
    expect(body.total).toBeGreaterThanOrEqual(1);
    expect(body.items.every((entry: { status: string }) => entry.status === 'corrected')).toBe(true);
    expect(await call('GET', '/time-entries?page=9999', token.manager)).toMatchObject({ status: 200, body: { items: [] } });
    expect((await call('GET', '/time-entries?from=2026-02-01&to=2026-01-01', token.manager)).status).toBe(400);
    expect((await call('GET', '/time-entries?pageSize=500', token.manager)).status).toBe(400);
  });

  it('see dashboard figures that match the database', async () => {
    const summary = (await call('GET', '/dashboard/summary', token.manager)).body;
    const db = asDb(token.manager);
    const [open, pending] = await Promise.all([
      db.from('time_entries').select('id', { count: 'exact', head: true }).is('clock_out', null),
      db.from('time_entry_details').select('id', { count: 'exact', head: true }).eq('status', 'pending').not('clock_out', 'is', null),
    ]);
    expect(summary.kpis.clockedInNow).toBe(open.count);
    expect(summary.kpis.pendingApprovals).toBe(pending.count);

    const week = (await call('GET', `/reports/summary?from=${weekStartOf(summary.today)}&to=${summary.today}&period=week`, token.manager)).body;
    expect(summary.kpis.weekWorkedMinutes).toBe(week.totals.workedMinutes);
    expect(summary.kpis.weekOvertimeMinutes).toBe(week.totals.overtimeMinutes);
    expect(summary.trend).toHaveLength(14);
  });

  it('get the same numbers in the report, its groups and the CSV', async () => {
    const today = (await call('GET', '/dashboard/summary', token.manager)).body.today;
    const from = new Date(Date.parse(today) - 21 * 86_400_000).toISOString().slice(0, 10);
    const query = `from=${from}&to=${new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10)}`;
    const byDay = (await call('GET', `/reports/summary?${query}&period=day`, token.manager)).body;
    const byWeek = (await call('GET', `/reports/summary?${query}&period=week`, token.manager)).body;
    const byMonth = (await call('GET', `/reports/summary?${query}&period=month`, token.manager)).body;

    expect(byDay.totals.overtimeMinutes).toBeGreaterThan(0);
    expect(byDay.totals.lateArrivals).toBeGreaterThan(0);
    expect(byWeek.totals).toEqual(byDay.totals);
    expect(byMonth.totals).toEqual(byDay.totals);

    const csv = await call('GET', `/reports/export?${query}&period=day`, token.manager);
    expect(csv.headers['content-disposition']).toContain('.csv');
    expect((csv.body as string).startsWith('\uFEFF')).toBe(true);
    const hours = (csv.body as string).trim().split('\r\n').slice(1).map((line) => Number(line.split(',')[2]));
    expect(hours.reduce((sum, value) => sum + value, 0)).toBeCloseTo(byDay.totals.workedMinutes / 60, 0);

    const saved = (await call('GET', '/reports/exports', token.manager)).body;
    expect(saved.some((file: { name: string }) => file.name.includes(from))).toBe(true);
    expect((await call('GET', '/reports/summary?from=2026-02-01&to=2026-01-01', token.manager)).status).toBe(400);
    expect((await call('GET', '/reports/summary?from=2024-01-01&to=2026-01-01', token.manager)).status).toBe(400);
    expect((await call('GET', '/reports/summary?from=2026-01-01&to=2026-01-31&period=year', token.manager)).status).toBe(400);
  });
});

function weekStartOf(day: string) {
  const date = new Date(`${day}T00:00:00Z`);
  return new Date(date.getTime() - date.getUTCDay() * 86_400_000).toISOString().slice(0, 10);
}
