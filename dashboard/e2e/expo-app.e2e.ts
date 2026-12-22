/**
 * The employee app (/mobile), run by Expo for the web at http://localhost:8082 against the real API.
 * It is the same React Native code that Expo Go runs on a phone, rendered by react-native-web.
 */
import { expect, test, type Page } from '@playwright/test';
import { api, parkTodaysEntries, PASSWORD, QA } from './helpers';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  const employee = await api.token(QA.employee);
  if ((await api.get('/time-entries/current', employee)).body.openEntry) await api.post('/time-entries/clock-out', employee);
});
test.afterAll(async () => {
  const employee = await api.token(QA.employee);
  if ((await api.get('/time-entries/current', employee)).body.openEntry) await api.post('/time-entries/clock-out', employee);
  await parkTodaysEntries();
});

const field = (page: Page, label: string) => page.getByRole('textbox', { name: label, exact: true });

test('registration needs a confirmed password and never sends the confirmation', async ({ page }) => {
  await page.goto('/register');
  await expect(page.getByText('Create an account', { exact: true }).first()).toBeVisible();
  const submit = page.getByRole('button', { name: 'Create account' });

  await field(page, 'Full name').fill('QA Registration');
  await field(page, 'Email').fill('qa-register@qa.timetracker.test');
  await field(page, 'Password').fill('short');
  await expect(page.getByLabel('At least 8 characters: not yet')).toBeVisible();
  await field(page, 'Password').fill('Register-2026');
  await expect(page.getByLabel('At least 8 characters: done')).toBeVisible();
  await expect(page.getByLabel('A digit: done')).toBeVisible();

  // Wrong as soon as it differs, even before the field is left.
  await field(page, 'Confirm password').fill('Register-2027');
  await expect(page.getByText('The passwords do not match.')).toBeVisible();
  await expect(submit).toBeDisabled();

  // Show and hide work for each field separately.
  await page.getByRole('button', { name: 'Show confirm password' }).click();
  await expect(field(page, 'Confirm password')).not.toHaveAttribute('type', 'password');
  await expect(field(page, 'Password')).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Hide confirm password' }).click();
  await expect(field(page, 'Confirm password')).toHaveAttribute('type', 'password');

  await field(page, 'Confirm password').fill('Register-2026');
  await expect(page.getByText('Passwords match')).toBeVisible();
  await expect(submit).toBeEnabled();

  // The request is caught here, so no account is created and no email is sent.
  let sent: Record<string, unknown> | null = null;
  await page.route('**/auth/register', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ session: null, message: 'Check your inbox' }) });
  });
  await submit.click();
  await expect(page.getByText('Check your inbox')).toBeVisible();
  expect(sent).toEqual({ name: 'QA Registration', email: 'qa-register@qa.timetracker.test', password: 'Register-2026' });
});

test('an employee signs in, works a day with a break and sees it in the history', async ({ page }) => {
  await page.goto('/login');
  await field(page, 'Email').fill(QA.employee);
  await field(page, 'Password').fill('wrong-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Email or password is incorrect')).toBeVisible();

  await field(page, 'Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/^Good (night|morning|afternoon|evening), QA$/)).toBeVisible();

  // The session survives a reload.
  await page.reload();
  await expect(page.getByText(/^Good (night|morning|afternoon|evening), QA$/)).toBeVisible();

  // Clock in. A quick second tap does not send a second request.
  const requests: string[] = [];
  page.on('request', (request) => request.url().includes('/clock-in') && requests.push(request.url()));
  const clockIn = page.getByRole('button', { name: 'Clock in', exact: true });
  await clockIn.dblclick();
  await expect(page.getByText(/^Clocked in at \d\d:\d\d/)).toBeVisible();
  expect(requests).toHaveLength(1);

  // The timer runs.
  const timer = page.getByRole('timer').first();
  const first = await timer.textContent();
  await expect(timer).not.toHaveText(first!, { timeout: 5_000 });

  await page.getByRole('button', { name: 'Start break' }).click();
  await expect(page.getByText('On a break')).toBeVisible();
  await expect(page.getByText(/^Break since \d\d:\d\d$/)).toBeVisible();
  await page.getByRole('button', { name: 'End break' }).click();
  await expect(page.getByText('Working', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /^Clock out\./ }).click();
  await expect(page.getByText('Clock out now?')).toBeVisible();
  await page.getByRole('button', { name: 'Keep working' }).click();
  await expect(page.getByText('Clock out now?')).toBeHidden();
  await page.getByRole('button', { name: /^Clock out\./ }).click();
  await page.getByRole('button', { name: 'Clock out', exact: true }).click();
  await expect(page.getByText(/^Clocked out at \d\d:\d\d with/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clock in', exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByText('History', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Pending').first()).toBeVisible();

  await page.getByRole('tab', { name: 'Shifts' }).click();
  await expect(page.getByText('Planned for the next four weeks')).toBeVisible();

  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(page.getByText(QA.employee)).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('the forgot password screen answers the same for every address', async ({ page }) => {
  await page.goto('/forgot-password');
  const send = page.getByRole('button', { name: 'Send reset link' });
  await expect(send).toBeDisabled();
  // Caught here, because Supabase limits reset emails per hour.
  await page.route('**/auth/forgot-password', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'If this email has an account, a reset link is on its way.' }) }),
  );
  await field(page, 'Email').fill('somebody@qa.timetracker.test');
  await send.click();
  await expect(page.getByText('If this email has an account')).toBeVisible();
});
