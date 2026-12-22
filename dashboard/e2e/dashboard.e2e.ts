import { expect, test } from '@playwright/test';
import { api, cancelLeftoverShifts, parkTodaysEntries, finishedEntry, QA, randomPastDay } from './helpers';

test.beforeAll(cancelLeftoverShifts);
test.afterAll(parkTodaysEntries);

test.describe.configure({ mode: 'serial' });

test('the dashboard shows the same figures as the API and updates live', async ({ page }) => {
  const manager = await api.token(QA.manager);
  const employee = await api.token(QA.employee);
  const open = (await api.get('/time-entries/current', employee)).body.openEntry;
  if (open) await api.post('/time-entries/clock-out', employee);

  await page.goto('/');
  const clockedIn = page.locator('.glass', { hasText: 'Clocked in now' }).locator('.sr-only');
  const summary = (await api.get('/dashboard/summary', manager)).body;
  await expect(clockedIn).toHaveText(String(summary.kpis.clockedInNow));
  await expect(page.locator('.glass', { hasText: 'Late arrivals today' }).locator('.sr-only')).toHaveText(String(summary.kpis.lateToday));
  await expect(page.getByText(/Live updates on/)).toBeVisible();

  // Clocking in on the phone shows up without reloading the page.
  const before = Number(await clockedIn.textContent());
  expect((await api.post('/time-entries/clock-in', employee)).status).toBe(201);
  try {
    await expect(clockedIn).toHaveText(String(before + 1), { timeout: 20_000 });
    await expect(page.getByText('QA Test Employee').first()).toBeVisible();
  } finally {
    await api.post('/time-entries/clock-out', employee);
  }
  await expect(clockedIn).toHaveText(String(before), { timeout: 20_000 });
});

test('entries are filtered, corrected with a note and approved', async ({ page }) => {
  const day = randomPastDay();
  await finishedEntry(day);

  await page.goto('/entries');
  await page.getByLabel('Employee').selectOption({ label: 'QA Test Employee' });
  await page.getByLabel('From').fill(day);
  await page.getByLabel('To').fill(day);
  await expect(page).toHaveURL(new RegExp(`from=${day}`));
  const row = page.locator('tbody tr', { hasText: 'QA Test Employee' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Corrected');

  // A correction needs a note. Without one the button stays disabled.
  await row.getByRole('button', { name: 'Correct' }).click();
  const dialog = page.getByRole('dialog', { name: 'Correct time entry' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Note (required)').fill('');
  await expect(dialog.getByRole('button', { name: 'Save correction' })).toBeDisabled();
  await dialog.getByLabel('Clock-out time').fill('23:00');
  await dialog.getByLabel('Clock-out date').fill(day);
  await dialog.getByLabel('Clock-in time').fill('22:00');
  await expect(dialog.getByText('1h from clock-in to clock-out')).toBeVisible();
  await dialog.getByLabel('Note (required)').fill('Checked against the paper sheet');
  await dialog.getByRole('button', { name: 'Save correction' }).click();
  await expect(page.getByText("Corrected QA's time")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Checked against the paper sheet');

  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText("Approved QA's time")).toBeVisible();
  await expect(row).toContainText('Approved');

  // The status filter lives in the address too.
  await page.getByLabel('Status').selectOption('approved');
  await expect(page).toHaveURL(/status=approved/);
  await expect(row).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear' }).first().click();
  await expect(page).toHaveURL(/\/entries$/);
});

test('a shift is planned, changed and cancelled', async ({ page }) => {
  await page.goto('/shifts');
  await page.getByRole('button', { name: 'Next week' }).click();
  await page.getByRole('button', { name: /^Plan a shift for QA Test Colleague on/ }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Plan a shift' });
  await dialog.getByLabel('Start').fill('05:00');
  await dialog.getByLabel('End').fill('06:30');
  await expect(dialog.getByText('1h 30m including breaks')).toBeVisible();
  await dialog.getByLabel('Location').fill('E2E Lab');
  await dialog.getByRole('button', { name: 'Plan shift' }).click();
  await expect(page.getByText("Planned QA's shift")).toBeVisible();

  const card = page.getByRole('button', { name: /05:00–06:30/ }).filter({ hasText: 'E2E Lab' }).first();
  await card.click();
  const change = page.getByRole('dialog', { name: 'Change shift' });
  await change.getByLabel('Location').fill('E2E Lab, room 2');
  await change.getByRole('button', { name: 'Save shift' }).click();
  await expect(page.getByText("Saved QA's shift")).toBeVisible();

  await page.getByRole('button', { name: /05:00–06:30/ }).filter({ hasText: 'E2E Lab, room 2' }).first().click();
  await page.getByRole('dialog', { name: 'Change shift' }).getByRole('button', { name: 'Cancel shift' }).click();
  await expect(page.getByText("Cancelled QA's shift")).toBeVisible();
});

test('a report is shown and exported as CSV', async ({ page }) => {
  await page.goto('/reports');
  await page.getByRole('button', { name: 'Last week' }).click();
  await expect(page.getByRole('heading', { name: 'By employee' })).toBeVisible();
  await page.getByRole('button', { name: 'By week' }).click();
  await expect(page.getByRole('button', { name: 'By week' })).toHaveAttribute('aria-pressed', 'true');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^time-report_\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d_by-week\.csv$/);
  const text = await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8');
  expect(text.replace(/^\uFEFF/, '').split('\r\n')[0]).toBe(
    'Week starting,Employee,Worked hours,Planned hours,Break minutes,Overtime hours,Late arrivals,Late minutes,Entries,Awaiting approval',
  );
  await expect(page.getByText('Exported the report as CSV')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Saved exports' })).toBeVisible();
});

test('a new password must be confirmed before it can be saved', async ({ page }) => {
  // Signed in, the page shows the form. Nothing is submitted, so the QA password stays the same.
  await page.goto('/reset-password');
  const save = page.getByRole('button', { name: 'Save password' });
  await page.getByLabel('New password').fill('Reset-2026');
  await page.getByLabel('Confirm password').fill('Reset-2027');
  await expect(page.getByText('The passwords do not match.')).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel('Confirm password').fill('Reset-2026');
  await expect(page.getByText('Passwords match.')).toBeVisible();
  await expect(save).toBeEnabled();
  await page.getByRole('button', { name: 'Show password' }).first().click();
  await expect(page.getByLabel('New password')).toHaveAttribute('type', 'text');
});
