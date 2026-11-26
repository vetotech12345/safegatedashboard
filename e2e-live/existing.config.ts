import { defineConfig, devices } from '@playwright/test'
/** Runs the mock-mode e2e specs against the LIVE dev server (VITE_USE_MOCK=false on :5173). */
export default defineConfig({
  testDir: '../e2e',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', headless: true },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
})
