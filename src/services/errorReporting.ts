import { env } from '@/config/env'

/**
 * Error-monitoring integration point. Wire a provider (Sentry, Datadog RUM, …) here when one is
 * chosen; VITE_ERROR_REPORTING_DSN enables it. Never send tokens, mobile numbers or other personal
 * data in reports.
 */
export function reportError(error: unknown, context?: Record<string, string>) {
  if (!env.errorReportingDsn) {
    if (!env.isProductionBuild) console.error('[error]', error, context ?? '')
    return
  }
  // Placeholder: forward `error` and `context` to the chosen provider's SDK.
}
