import { defineConfig, devices } from '@playwright/test';

export const UI_URL = process.env.E2E_UI_URL ?? 'http://localhost:3000';
export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:8080';

// The suite mutates shared state (balances, users, posted transactions), so it runs
// serially against a freshly seeded stack: `docker compose down -v && docker compose up -d --build`.
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: process.env.E2E_VIDEO ? 'on' : 'retain-on-failure',
  },
  projects: [
    { name: 'api', testDir: './tests/api', use: { baseURL: API_URL } },
    {
      name: 'ui',
      testDir: './tests/ui',
      dependencies: ['api'],
      use: { ...devices['Desktop Chrome'], baseURL: UI_URL, viewport: { width: 1280, height: 900 } },
    },
  ],
});
