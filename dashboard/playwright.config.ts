import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the real API and Supabase project. They sign in with the QA accounts from
 * /database/qa-accounts.sql and only change those accounts' data. The API and the dashboard are
 * started if they are not running yet.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: 'test-results',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
  },
  projects: [
    { name: 'setup', testMatch: '**/auth.setup.ts' },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: 'e2e/.auth/manager.json' },
      dependencies: ['setup'],
      testMatch: ['**/dashboard.e2e.ts', '**/responsive.e2e.ts'],
    },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, hasTouch: true, storageState: 'e2e/.auth/manager.json' },
      dependencies: ['setup'],
      testMatch: '**/responsive.e2e.ts',
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], storageState: 'e2e/.auth/manager.json' },
      dependencies: ['setup'],
      testMatch: ['**/responsive.e2e.ts', '**/mobile.e2e.ts'],
    },
    {
      // The employee app from /mobile, served by Expo for the web.
      name: 'expo-app',
      use: { ...devices['Pixel 7'], baseURL: 'http://localhost:8082' },
      testMatch: '**/expo-app.e2e.ts',
    },
  ],
  webServer: [
    { command: 'npm run dev', cwd: '../backend', url: 'http://localhost:4100/health', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npm run dev', url: 'http://localhost:5174', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npm run web', cwd: '../mobile', url: 'http://localhost:8082', reuseExistingServer: true, timeout: 180_000 },
  ],
});
