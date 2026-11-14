import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against the dev server in MOCK mode (no backend needed).
 * They exercise the UI and the mock API contract, not a live Spring Boot server.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // The dev server compiles each lazy page on first visit; keep parallelism modest and timeouts generous.
  workers: process.env.CI ? 2 : 3,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx vite --port 5174 --strictPort --mode e2e',
    url: 'http://localhost:5174',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
