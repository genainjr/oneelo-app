import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const apiPort = process.env.E2E_API_PORT || '4001';
const webPort = process.env.E2E_WEB_PORT || '3001';
const apiUrl = `http://127.0.0.1:${apiPort}`;
const webUrl = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  globalSetup: path.resolve(__dirname, 'e2e/global-setup.ts'),
  globalTeardown: path.resolve(__dirname, 'e2e/global-teardown.ts'),
  use: {
    baseURL: webUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    headless: true,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.PW_SKIP_WEBSERVER
    ? undefined
    : [
        {
          command: 'npm run start:dev -w apps/api',
          cwd: path.resolve(__dirname, '../..'),
          port: Number(apiPort),
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: {
            ...process.env,
            NODE_ENV: 'test',
            PORT: apiPort,
            DISABLE_BACKGROUND_WORKERS: 'true',
            CORS_ORIGIN: webUrl,
            JWT_SECRET: process.env.JWT_SECRET || 'e2e-test-jwt-secret-key',
          },
        },
        {
          command: `npx next dev --port ${webPort}`,
          cwd: __dirname,
          port: Number(webPort),
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: {
            ...process.env,
            INTERNAL_API_URL: apiUrl,
            NEXT_PUBLIC_API_URL: apiUrl,
          },
        },
      ],
});
