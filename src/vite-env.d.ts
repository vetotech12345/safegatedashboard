/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_USE_MOCK?: string
  readonly VITE_SHOW_DEMO_ACCOUNTS?: string
  readonly VITE_MOCK_LATENCY_MS?: string
  readonly VITE_ERROR_REPORTING_DSN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
