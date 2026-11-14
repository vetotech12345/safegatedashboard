import { isAxiosError, isCancel } from 'axios'
import type { ApiErrorBody } from '@/types/api'

export type ApiErrorKind =
  | 'validation'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'rateLimited'
  | 'server'
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'unknown'

const DEFAULT_MESSAGES: Record<ApiErrorKind, string> = {
  validation: 'Please check the highlighted fields.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: "You don't have permission to do that.",
  notFound: "We couldn't find what you were looking for.",
  conflict: 'This item was changed by someone else. Refresh and try again.',
  rateLimited: 'Too many requests. Please wait a moment and try again.',
  server: 'Something went wrong on the server. Please try again shortly.',
  network: "Can't reach the server. Check your connection and try again.",
  timeout: 'The server is taking too long to respond. Please try again.',
  cancelled: 'The request was cancelled.',
  unknown: 'Something went wrong. Please try again.',
}

/**
 * Every failed API call is turned into an ApiError. `message` is always safe to show:
 * it is the backend's user-facing message (the contract says so) or a generic fallback.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  readonly code: string | null
  readonly fieldErrors: Record<string, string>
  readonly retryAfterSeconds: number | null

  constructor(init: {
    kind: ApiErrorKind
    message?: string
    status?: number | null
    code?: string | null
    fieldErrors?: Record<string, string>
    retryAfterSeconds?: number | null
  }) {
    super(init.message || DEFAULT_MESSAGES[init.kind])
    this.name = 'ApiError'
    this.kind = init.kind
    this.status = init.status ?? null
    this.code = init.code ?? null
    this.fieldErrors = init.fieldErrors ?? {}
    this.retryAfterSeconds = init.retryAfterSeconds ?? null
  }

  get hasFieldErrors() {
    return Object.keys(this.fieldErrors).length > 0
  }
}

function kindForStatus(status: number): ApiErrorKind {
  if (status === 400 || status === 422) return 'validation'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'notFound'
  if (status === 409) return 'conflict'
  if (status === 413 || status === 415) return 'validation'
  if (status === 429) return 'rateLimited'
  if (status >= 500) return 'server'
  return 'unknown'
}

function isErrorBody(data: unknown): data is ApiErrorBody {
  return typeof data === 'object' && data !== null && 'message' in data
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (isCancel(error)) return new ApiError({ kind: 'cancelled' })
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return new ApiError({ kind: 'timeout' })
    const response = error.response
    if (!response) return new ApiError({ kind: 'network' })
    const kind = kindForStatus(response.status)
    const body = isErrorBody(response.data) ? response.data : null
    const fieldErrors: Record<string, string> = {}
    for (const violation of body?.errors ?? []) {
      if (violation.field && !fieldErrors[violation.field]) fieldErrors[violation.field] = violation.message
    }
    const retryAfter = Number(response.headers?.['retry-after'])
    // 5xx bodies may carry internal details in some setups; always show the generic text.
    const message = kind === 'server' ? undefined : body?.message
    return new ApiError({
      kind,
      status: response.status,
      code: body?.code ?? null,
      message,
      fieldErrors,
      retryAfterSeconds: Number.isFinite(retryAfter) ? retryAfter : null,
    })
  }
  return new ApiError({ kind: 'unknown' })
}

export function errorMessage(error: unknown): string {
  return toApiError(error).message
}
