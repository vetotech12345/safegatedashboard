import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Upper-case drive letter on Windows: a lower-case one (c:\…) makes Vite/Vitest treat "@/x" and "./x"
// imports of the same file as two different modules (two copies of stores or the API client).
const srcDir = fileURLToPath(new URL('./src', import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase())

// Standalone config (not merged with vite.config.ts): the dev server's optimizeDeps settings
// must not apply to the test runner.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': srcDir },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    testTimeout: 15000,
    // Component tests run against the mock API with no simulated latency.
    env: { VITE_USE_MOCK: 'false', VITE_MOCK_LATENCY_MS: '0' },
  },
})
