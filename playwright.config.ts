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
    // Sheets slide in and out; most tests do not wait for that, so they run without motion. The sheet
    // animation tests turn motion back on themselves (tests/e2e/browse.spec.ts).
    reducedMotion: 'reduce',
  },
  projects: [
    // Phone first: the app is built for one hand at a karaoke table.
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    // Tests run against a production build of the app with a small fixed song list (tests/fixtures/songs.csv),
    // so the tests do not change when data/songs.csv grows.
    command: 'npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4173 --strictPort',
    env: { SONGS_CSV: 'tests/fixtures/songs.csv', ARTISTS_CSV: 'tests/fixtures/artists.csv', ALIASES_CSV: 'tests/fixtures/aliases.csv' },
    port: PORT,
    reuseExistingServer: false,
  },
});
