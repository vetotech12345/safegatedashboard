/**
 * Runtime configuration from Vite env variables (see .env.example).
 *
 * Mock mode is a development aid only. It is forced off in production builds
 * (`vite build` runs in mode "production"), so a misconfigured deploy can never
 * serve fictional data or the mock sign-in.
 */
const mode = import.meta.env.MODE
const isProductionBuild = mode === 'production'

function trimSlash(url: string) {
  return url.replace(/\/+$/, '')
}

export const env = {
  mode,
  isProductionBuild,
  apiBaseUrl: trimSlash(import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1'),
  useMock: !isProductionBuild && import.meta.env.VITE_USE_MOCK === 'true',
  showDemoAccounts: !isProductionBuild && import.meta.env.VITE_SHOW_DEMO_ACCOUNTS !== 'false',
  mockLatencyMs: Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 350),
  errorReportingDsn: import.meta.env.VITE_ERROR_REPORTING_DSN || '',
  requestTimeoutMs: 20_000,
} as const
