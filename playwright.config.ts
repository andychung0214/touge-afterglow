import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 75000,
  use: {
    baseURL: 'http://127.0.0.1:4312/',
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      executablePath: process.env['CHROMIUM_PATH'],
      args: ['--enable-unsafe-swiftshader', '--no-default-browser-check'],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node tests/serve.cjs',
    url: 'http://127.0.0.1:4312/',
    reuseExistingServer: !process.env['CI'],
  },
});
