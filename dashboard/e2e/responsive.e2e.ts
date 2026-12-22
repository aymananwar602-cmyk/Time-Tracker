import { expect, test } from '@playwright/test';
import { expectNoSidewaysScroll } from './helpers';

const PAGES = [
  { path: '/', heading: 'Dashboard' },
  { path: '/entries', heading: 'Time entries' },
  { path: '/shifts', heading: 'Shift planner' },
  { path: '/reports', heading: 'Reports' },
];

for (const { path, heading } of PAGES) {
  test(`${heading} fits the screen`, async ({ page }, info) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    // Wait until the content has loaded, not only the skeleton.
    await expect(page.locator('[aria-busy="true"], .skeleton')).toHaveCount(0, { timeout: 30_000 });
    await expectNoSidewaysScroll(page);
    await page.screenshot({ path: `test-results/screens/${info.project.name}-${heading.replaceAll(' ', '-').toLowerCase()}.png`, fullPage: true });
  });
}
