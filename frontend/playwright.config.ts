import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Playwright configuration.
 *
 * E2E isolation: an isolated local FastAPI backend on :8001 (throwaway
 * SQLite DATABASE_URL) is started alongside the Next dev server, and the
 * app under test points at it via NEXT_PUBLIC_API_URL, so route.fetch()
 * in specs resolves against that local backend, never production.
 * E2E_API_URL overrides the backend origin; NEXT_PUBLIC_API_URL
 * overrides the origin the app itself calls (see docs/testing.md).
 */

// Default to the isolated :8001 backend this config starts below (CI sets
// E2E_API_URL explicitly to the same value). Without this the app falls
// back to its own :8000 default while the specs' mocks listen on :8001,
// so every API-backed test fails.
const e2eApiUrl = process.env.E2E_API_URL || 'http://localhost:8001';
const appApiUrl = process.env.NEXT_PUBLIC_API_URL || e2eApiUrl;
const e2eDatabaseUrl = process.env.E2E_DATABASE_URL || 'sqlite:///' + join(tmpdir(), 'scentrix-e2e.db').split('\\').join('/');

export default defineConfig({
  testDir: './tests',
  // Serial everywhere — all specs share one temporary SQLite backend, so
  // parallel workers would race quiz sessions and ratings against each
  // other. Retries stay at 0: deterministic functional failures are not
  // re-run; retain-on-failure diagnostics (trace/screenshot) aid triage.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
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
      env: {
        NEXT_PUBLIC_API_URL: appApiUrl,
      },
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
