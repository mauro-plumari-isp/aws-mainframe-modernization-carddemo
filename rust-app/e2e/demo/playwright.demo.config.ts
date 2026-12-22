import { defineConfig, devices } from '@playwright/test';

// Records the demo video (see ../../scripts/record-demo.sh). Not part of the E2E suite.
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.demo\.ts/,
  workers: 1,
  timeout: 600_000,
  reporter: 'list',
  outputDir: process.env.DEMO_OUT ?? './out',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.E2E_UI_URL ?? 'http://localhost:3000',
    viewport: { width: 1280, height: 800 },
    video: { mode: 'on', size: { width: 1280, height: 800 } },
    launchOptions: { slowMo: Number(process.env.DEMO_SLOWMO ?? 120) },
  },
});
