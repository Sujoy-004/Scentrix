import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration.
 *
 * E2E isolation: when E2E_API_URL is set (the CI e2e job sets it to
 * http://localhost:8001 with a throwaway SQLite DATABASE_URL), an isolated
 * local FastAPI backend is started alongside the Next dev server and the
 * app under test points at it via NEXT_PUBLIC_API_URL. route.fetch() in
 * specs then resolves against that local backend, never production.
 * When E2E_API_URL is unset, no backend is started and specs rely on
 * their MSW / page.route mocks plus whatever NEXT_PUBLIC_API_URL says --
 * local runs should set NEXT_PUBLIC_API_URL=http://localhost:8000 and run
 * the backend themselves (see docs/testing.md).
 */

const e2eApiUrl = process.env.E2E_API_URL;
const e2eDatabaseUrl = process.env.E2E_DATABASE_URL || 'sqlite:///./scentrix-e2e.db';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'Mobile Chrome', use: { ...devices['Pixel 5'] } },
    { name: 'Mobile Safari', use: { ...devices['iPhone 12'] } },
  ],
  webServer: [
    // Next dev server for the app under test.
    {
      command: 'npm run dev',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
    },
    // Isolated local FastAPI backend (only when E2E_API_URL is set).
    ...(e2eApiUrl
      ? [
          {
            command:
              'python -m uvicorn app.main:app --host 127.0.0.1 --port 8001',
            url: 'http://127.0.0.1:8001/health',
            reuseExistingServer: false,
            cwd: '../backend',
            env: {
              DATABASE_URL: e2eDatabaseUrl,
              ALLOWED_ORIGINS: 'http://localhost:3000',
            },
          },
        ]
      : []),
  ],
});
