import { defineConfig, devices } from '@playwright/test'

/** Live crawl against a running backend. See crawl.live.ts. */
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.live\.ts/,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', headless: true },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: {
    command: 'npx vite --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
