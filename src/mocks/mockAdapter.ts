// DEVELOPMENT ONLY. Axios adapter that answers API calls in the browser.
//
// Only the transport changes in mock mode: every feature module calls the same paths with the same
// DTOs as against the Spring Boot backend. This file is loaded with a dynamic import that is
// compiled out of production builds (see services/apiClient.ts).

import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { env } from '@/config/env'
import './handlers'
import { isResponse, matchRoute, MockHttpError, type MockRequest } from './http'
import { simulate } from './simulator'
import { getDb, scheduleSave } from './store'

function headersOf(config: InternalAxiosRequestConfig): Record<string, string> {
  const out: Record<string, string> = {}
  const raw = AxiosHeaders.from(config.headers).toJSON() as Record<string, unknown>
  for (const [k, v] of Object.entries(raw)) if (v !== undefined && v !== null && v !== false) out[k.toLowerCase()] = String(v)
  return out
}

function parseBody(data: unknown): unknown {
  if (typeof data !== 'string') return data
  if (!data) return undefined
  try {
    return JSON.parse(data)
  } catch {
    return data
  }
}

function toRequest(config: InternalAxiosRequestConfig): MockRequest {
  const url = new URL(config.url ?? '/', 'http://mock.local')
  const query: Record<string, string> = {}
  url.searchParams.forEach((v, k) => (query[k] = v))
  for (const [k, v] of Object.entries((config.params ?? {}) as Record<string, unknown>)) {
    if (v !== undefined && v !== null && v !== '') query[k] = String(v)
  }
  return {
    method: (config.method ?? 'get').toUpperCase(),
    path: url.pathname.replace(/\/+$/, '') || '/',
    params: {},
    query,
    body: parseBody(config.data),
    headers: headersOf(config),
  }
}

function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T)
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const mockAdapter: AxiosAdapter = async (config) => {
  await delay(env.mockLatencyMs * (0.6 + Math.random() * 0.8))
  const req = toRequest(config)
  const db = getDb()
  simulate(db)

  const respond = (status: number, data: unknown, headers: Record<string, string> = {}): AxiosResponse => ({
    data,
    status,
    statusText: String(status),
    headers: new AxiosHeaders({ 'content-type': 'application/json', ...headers }),
    config,
    request: { mock: true },
  })

  const reject = (status: number, code: string, message: string, errors: { field: string; message: string }[] = [], headers: Record<string, string> = {}) => {
    const response = respond(status, { success: false, code, message, errors, timestamp: new Date().toISOString(), path: `/api/v1${req.path}` }, headers)
    throw new AxiosError(message, status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST, config, response.request, response)
  }

  const match = matchRoute(req.method, req.path)
  if (!match) {
    return reject(404, 'NOT_FOUND', `Mock API: no handler for ${req.method} ${req.path}`)
  }
  req.params = match.params
  try {
    const result = await match.handler({ req, db })
    if (req.method !== 'GET') scheduleSave()
    if (isResponse(result)) return respond(result.status, clone(result.data), result.headers)
    return respond(200, clone(result))
  } catch (error) {
    if (req.method !== 'GET') scheduleSave() // e.g. failed OTP attempts are counted
    if (error instanceof MockHttpError) {
      const retryAfter = (error as MockHttpError & { retryAfter?: number }).retryAfter
      return reject(error.status, error.code, error.message, error.errors, retryAfter ? { 'retry-after': String(retryAfter) } : {})
    }
    console.error('[mock api]', error)
    return reject(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again shortly.')
  }
}
