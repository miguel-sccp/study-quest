import { defineConfig } from '@playwright/test';

// SQ_CHROMIUM lets CI/sandboxes point to a preinstalled browser.
const executablePath = process.env.SQ_CHROMIUM || undefined;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:1420/',
    viewport: { width: 1400, height: 900 },
    launchOptions: executablePath ? { executablePath } : {},
    acceptDownloads: true,
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'pnpm dev', env: { VITE_E2E: '1' }, url: 'http://127.0.0.1:1420/', reuseExistingServer: true, timeout: 120_000 },
});
