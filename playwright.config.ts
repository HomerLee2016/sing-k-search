import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    // Each test starts clean; the offline test turns service workers back on.
    serviceWorkers: 'block',
  },
  projects: [
    // Phone first: the app is built for one hand at a karaoke table.
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    // Tests run against the production build, the same files that get deployed. CI builds in an earlier step.
    command: process.env.CI ? 'npm run preview' : 'npm run build && npm run preview',
    port: PORT,
    reuseExistingServer: false,
  },
});
