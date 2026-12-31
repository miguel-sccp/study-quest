import { defineConfig, devices } from '@playwright/test';

// SQ_CHROMIUM lets CI/sandboxes point to a preinstalled browser.
const executablePath = process.env.SQ_CHROMIUM || undefined;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:1420/',
    acceptDownloads: true,
    screenshot: 'only-on-failure',
    // As telas seguem o idioma do sistema: os testes rodam em português.
    locale: 'pt-BR',
  },
  projects: [
    {
      name: 'computador',
      testIgnore: /(iphone|barra)\.spec\.ts/,
      use: { browserName: 'chromium', viewport: { width: 1400, height: 900 }, launchOptions: executablePath ? { executablePath } : {} },
    },
    // Versão web no iPhone: WebKit (o motor do Safari) com tela, toque e densidade de iPhone.
    { name: 'iphone', testMatch: /(iphone|barra)\.spec\.ts/, use: { ...devices['iPhone 13'] } },
  ],
  webServer: { command: 'pnpm dev', env: { VITE_E2E: '1' }, url: 'http://127.0.0.1:1420/', reuseExistingServer: true, timeout: 120_000 },
});
