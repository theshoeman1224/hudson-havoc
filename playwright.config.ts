import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4199);
const isCi = Boolean(process.env.CI);
/** WebKit needs system libraries that `playwright install --with-deps` adds; see README. */
const withWebKit = process.env.E2E_WEBKIT === '1';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: isCi,
  retries: 0,
  fullyParallel: true,
  // Software-rendered WebGL is CPU-heavy, so leave most cores free for it.
  workers: isCi ? 2 : '40%',
  // The machines of CI draw without a GPU on few cores. They need up to 48 s for tests that take 10 s here.
  timeout: isCi ? 120_000 : 60_000,
  expect: { timeout: 20_000 },
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // It would bypass the answers that tests fake. tests/e2e/offline.spec.ts allows it.
    serviceWorkers: 'block',
  },
  // Always tests a fresh production build, never the dev server or a stale dist folder.
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
      },
    },
    {
      name: 'mobile-chromium-emulated',
      use: {
        ...devices['Pixel 7 landscape'],
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
      },
    },
    {
      name: 'desktop-firefox',
      use: {
        ...devices['Desktop Firefox'],
        launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } },
      },
    },
    ...(withWebKit
      ? [{ name: 'mobile-webkit-emulated', use: { ...devices['iPhone 15 landscape'] } }]
      : []),
  ],
});
