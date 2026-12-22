import { expect, type Page } from '@playwright/test';

export const API = 'http://localhost:4100';
export const PASSWORD = 'TimeTracker-2026';
export const QA = {
  employee: 'qa-employee@qa.timetracker.test',
  colleague: 'qa-employee2@qa.timetracker.test',
  manager: 'qa-manager@qa.timetracker.test',
};

const tokens = new Map<string, { accessToken: string; expiresAt: number }>();

async function send<T>(method: string, path: string, token?: string, body?: object): Promise<{ status: number; body: T }> {
  const response = await fetch(API + path, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json().catch(() => null)) as T };
}

export const api = {
  /** Signs in once per account and test process. The API allows 10 sign-ins a minute, so it waits on 429. */
  async token(email: string): Promise<string> {
    const cached = tokens.get(email);
    if (cached && cached.expiresAt * 1000 > Date.now() + 120_000) return cached.accessToken;
    for (let attempt = 1; ; attempt++) {
      const { status, body } = await send<{ session: { accessToken: string; expiresAt: number } }>('POST', '/auth/login', undefined, { email, password: PASSWORD });
      if (status === 200) {
        tokens.set(email, body.session);
        return body.session.accessToken;
      }
      if (status !== 429 || attempt >= 4) throw new Error(`${email} cannot sign in (${status})`);
      await new Promise((resolve) => setTimeout(resolve, 20_000));
    }
  },
  get: <T = any>(path: string, token: string) => send<T>('GET', path, token),
  post: <T = any>(path: string, token: string, body?: object) => send<T>('POST', path, token, body),
  patch: <T = any>(path: string, token: string, body?: object) => send<T>('PATCH', path, token, body),
};

/** A random past day, so entries of different runs never overlap. */
export function randomPastDay() {
  return new Date(Date.UTC(2001, 0, 1) + Math.floor(Math.random() * 5000) * 86_400_000).toISOString().slice(0, 10);
}

/** A finished entry of the QA employee, moved to `day`, waiting for approval after the correction. */
export async function finishedEntry(day: string) {
  const employee = await api.token(QA.employee);
  const manager = await api.token(QA.manager);
  const open = (await api.get('/time-entries/current', employee)).body.openEntry;
  if (open) await api.post('/time-entries/clock-out', employee);
  const entry = (await api.post('/time-entries/clock-in', employee)).body;
  await api.post('/time-entries/clock-out', employee);
  const moved = await api.patch(`/time-entries/${entry.id}`, manager, {
    clockIn: `${day}T06:00:00Z`,
    clockOut: `${day}T14:00:00Z`,
    note: 'Prepared by the end-to-end tests',
  });
  expect(moved.status).toBe(200);
  return entry.id as string;
}

/** The page must never scroll sideways. */
export async function expectNoSidewaysScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll, 'page is wider than the screen').toBeLessThanOrEqual(width);
}

/** Cancels shifts that an earlier, interrupted run left behind, so the same times can be planned again. */
export async function cancelLeftoverShifts() {
  const manager = await api.token(QA.manager);
  const colleague = (await api.get('/auth/me', await api.token(QA.colleague))).body.id;
  const today = (await api.get('/dashboard/summary', manager)).body.today as string;
  for (const offset of [0, 7, 14]) {
    const week = new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    const shifts = (await api.get(`/shifts?week=${week}&employeeId=${colleague}`, manager)).body as { id: string; location: string; cancelledAt: string | null }[];
    for (const shift of shifts.filter((item) => !item.cancelledAt && item.location.startsWith('E2E'))) {
      await api.patch(`/shifts/${shift.id}`, manager, { cancelled: true });
    }
  }
}

/** Moves the QA accounts' finished entries of today to a past day and approves them. */
export async function parkTodaysEntries() {
  const admin = await api.token('qa-admin@qa.timetracker.test');
  const today = (await api.get('/dashboard/summary', admin)).body.today as string;
  const day = randomPastDay();
  let slot = 0;
  for (const email of [QA.employee, QA.colleague]) {
    const id = (await api.get('/auth/me', await api.token(email))).body.id;
    const { items } = (await api.get(`/time-entries?employeeId=${id}&from=${today}&to=${today}&pageSize=100`, admin)).body;
    for (const entry of items.filter((item: { clockOut: string | null }) => item.clockOut)) {
      const start = Date.parse(`${day}T00:00:00Z`) + slot++ * 120_000;
      await api.patch(`/time-entries/${entry.id}`, admin, {
        clockIn: new Date(start).toISOString(),
        clockOut: new Date(start + 60_000).toISOString(),
        note: 'Parked by the tests',
      });
      await api.patch(`/time-entries/${entry.id}/approve`, admin);
    }
  }
}
