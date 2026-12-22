import { expect, test } from '@playwright/test';
import { api, cancelLeftoverShifts, expectNoSidewaysScroll, finishedEntry, QA, randomPastDay } from './helpers';

test.beforeAll(cancelLeftoverShifts);

test('pages are one tap away in the bottom navigation', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Pages' });
  await expect(nav).toBeVisible();
  await nav.getByRole('link', { name: 'Entries' }).tap();
  await expect(page.getByRole('heading', { name: 'Time entries', level: 1 })).toBeVisible();
  await nav.getByRole('link', { name: 'Reports' }).tap();
  await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible();
});

test('the menu opens, closes with Escape and signs out from there', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open menu' }).tap();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('an entry is approved from its card by touch', async ({ page }) => {
  const day = randomPastDay();
  await finishedEntry(day);
  await page.goto(`/entries?employee=${(await api.get('/auth/me', await api.token(QA.employee))).body.id}&from=${day}&to=${day}`);
  const card = page.getByRole('list', { name: 'Time entries' }).getByRole('listitem').filter({ hasText: 'QA Test Employee' });
  await expect(card).toHaveCount(1);
  await expectNoSidewaysScroll(page);
  await card.getByRole('button', { name: 'Approve' }).tap();
  await expect(page.getByText("Approved QA's time")).toBeVisible();
  await expect(card).toContainText('Approved');
});

test('a shift is planned on a phone, in a sheet from the bottom', async ({ page }) => {
  await page.goto('/shifts');
  await page.getByRole('button', { name: 'Next week' }).tap();
  await page.getByRole('tab').nth(1).tap();
  await page.getByRole('button', { name: /^Plan a shift for QA Test Colleague on/ }).tap();
  const dialog = page.getByRole('dialog', { name: 'Plan a shift' });
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  const height = page.viewportSize()!.height;
  expect(Math.round(box.y + box.height)).toBeGreaterThanOrEqual(height - 2);

  await dialog.getByLabel('Start').fill('04:00');
  await dialog.getByLabel('End').fill('04:45');
  await dialog.getByLabel('Location').fill('E2E Phone');
  await dialog.getByRole('button', { name: 'Plan shift' }).tap();
  await expect(page.getByText("Planned QA's shift")).toBeVisible();
  await page.getByRole('button', { name: /04:00–04:45/ }).filter({ hasText: 'E2E Phone' }).first().tap();
  await page.getByRole('dialog', { name: 'Change shift' }).getByRole('button', { name: 'Cancel shift' }).tap();
  await expect(page.getByText("Cancelled QA's shift")).toBeVisible();
});
