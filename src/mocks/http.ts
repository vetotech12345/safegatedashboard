// DEVELOPMENT ONLY. Minimal request/response plumbing for the mock API.

import type { Page } from '@/types/api'
import type { MockDb } from './db'

export interface MockRequest {
  method: string
  /** Path below the API base, e.g. "/residents/123". */
  path: string
  params: Record<string, string>
  query: Record<string, string>
  body: unknown
  headers: Record<string, string>
}

export interface MockResponse {
  status: number
  data?: unknown
  headers?: Record<string, string>
}

/** Error body identical to the backend's ApiError JSON. */
export class MockHttpError extends Error {
  readonly status: number
  readonly code: string
  readonly errors: { field: string; message: string }[]

  constructor(status: number, code: string, message: string, errors: { field: string; message: string }[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.errors = errors
  }
}

export const fail = {
  validation: (errors: { field: string; message: string }[], message = 'Please check the highlighted fields.') =>
    new MockHttpError(400, 'VALIDATION_FAILED', message, errors),
  field: (code: string, field: string, message: string, status = 400) => new MockHttpError(status, code, message, [{ field, message }]),
  badRequest: (code: string, message: string) => new MockHttpError(400, code, message),
  unauthorized: (code = 'UNAUTHORIZED', message = 'Please sign in to continue.') => new MockHttpError(401, code, message),
  forbidden: (code = 'ACCESS_DENIED', message = "You don't have permission to do that.") => new MockHttpError(403, code, message),
  notFound: (code = 'NOT_FOUND', message = "We couldn't find what you were looking for.") => new MockHttpError(404, code, message),
  conflict: (code: string, message: string) => new MockHttpError(409, code, message),
  tooMany: (code: string, message: string) => new MockHttpError(429, code, message),
}

export type Handler = (ctx: { req: MockRequest; db: MockDb }) => MockResponse | unknown | Promise<unknown>

interface Route {
  method: string
  pattern: RegExp
  keys: string[]
  handler: Handler
}

const routes: Route[] = []

export function route(method: string, path: string, handler: Handler) {
  const keys: string[] = []
  const pattern = new RegExp(
    '^' +
      path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
        keys.push(key)
        return '([^/]+)'
      }) +
      '/?$',
  )
  routes.push({ method: method.toUpperCase(), pattern, keys, handler })
}

export function matchRoute(method: string, path: string): { handler: Handler; params: Record<string, string> } | null {
  for (const r of routes) {
    if (r.method !== method.toUpperCase()) continue
    const m = r.pattern.exec(path)
    if (!m) continue
    const params: Record<string, string> = {}
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])))
    return { handler: r.handler, params }
  }
  return null
}

export function isResponse(value: unknown): value is MockResponse {
  return typeof value === 'object' && value !== null && 'status' in value && Object.keys(value).every((k) => ['status', 'data', 'headers'].includes(k))
}

// ---------------------------------------------------------------- query helpers

export function pageParams(req: MockRequest, defaultSize = 20) {
  const page = Math.max(0, Number(req.query.page ?? 0) || 0)
  const size = Math.min(100, Math.max(1, Number(req.query.size ?? defaultSize) || defaultSize))
  return { page, size }
}

export function paginate<T>(items: T[], page: number, size: number): Page<T> {
  const start = page * size
  const content = items.slice(start, start + size)
  const totalPages = Math.ceil(items.length / size)
  return {
    content,
    number: page,
    size,
    totalElements: items.length,
    totalPages,
    first: page === 0,
    last: (page + 1) * size >= items.length,
    numberOfElements: content.length,
    empty: content.length === 0,
  }
}

/** Applies `sort=field,dir` when the field is in the endpoint's whitelist (otherwise the default). */
export function applySort<T>(items: T[], sort: string | undefined, allowed: string[], fallback: (a: T, b: T) => number): T[] {
  const [field, dir] = (sort ?? '').split(',')
  if (!field || !allowed.includes(field)) return [...items].sort(fallback)
  const sign = dir === 'desc' ? -1 : 1
  return [...items].sort((a, b) => {
    const av = (a as Record<string, unknown>)[field]
    const bv = (b as Record<string, unknown>)[field]
    if (av === bv) return 0
    if (av === null || av === undefined) return 1
    if (bv === null || bv === undefined) return -1
    return (typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv), 'en', { numeric: true })) * sign
  })
}

export function matchesQuery(q: string | undefined, ...values: (string | null | undefined)[]) {
  if (!q) return true
  const needle = q.toLowerCase().trim()
  return values.some((v) => v?.toLowerCase().includes(needle))
}

export function bodyOf<T>(req: MockRequest): Partial<T> {
  return (req.body ?? {}) as Partial<T>
}
