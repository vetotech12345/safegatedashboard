import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, refreshAccessToken, sessionEvents, setApiAdapter, setSocietyIdProvider } from './apiClient'
import { ApiError, toApiError } from './apiError'
import { tokenStore } from './tokenStore'

// Controlled fake transport: tests decide every response (no mock backend, no network).
function respond(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  const response = { data, status, statusText: String(status), headers: new AxiosHeaders(), config, request: {} }
  if (status >= 400) throw new AxiosError('error', 'ERR_BAD_REQUEST', config, {}, response)
  return response
}

let refreshCalls = 0
let seen: InternalAxiosRequestConfig[] = []

beforeEach(() => {
  refreshCalls = 0
  seen = []
  tokenStore.setTokens({ accessToken: 'old', refreshToken: 'rt-1', expiresIn: 900 })
  setSocietyIdProvider(() => 'society-1')
})
afterEach(() => {
  setApiAdapter(undefined)
  tokenStore.clear()
})

const adapter: AxiosAdapter = async (config) => {
  seen.push(config)
  if (config.url === '/auth/refresh') {
    refreshCalls++
    await new Promise((r) => setTimeout(r, 10))
    const body = JSON.parse(config.data as string)
    if (body.refreshToken !== 'rt-1') return respond(config, 401, { code: 'REFRESH_TOKEN_REUSED', message: 'Session ended' })
    return respond(config, 200, { accessToken: 'new', refreshToken: 'rt-2', tokenType: 'Bearer', expiresIn: 900, refreshExpiresIn: 1000, user: { id: 'u1' } })
  }
  const auth = AxiosHeaders.from(config.headers).get('Authorization')
  if (auth !== 'Bearer new') return respond(config, 401, { code: 'INVALID_TOKEN', message: 'expired' })
  return respond(config, 200, { ok: true })
}

describe('apiClient', () => {
  it('refreshes once for concurrent 401s and retries with the new token', async () => {
    setApiAdapter(adapter)
    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')])
    expect(results.map((r) => r.data.ok)).toEqual([true, true, true])
    expect(refreshCalls).toBe(1)
    expect(tokenStore.getAccessToken()).toBe('new')
    expect(tokenStore.getRefreshToken()).toBe('rt-2')
  })

  it('sends the selected society as X-Society-Id', async () => {
    setApiAdapter(adapter)
    tokenStore.setTokens({ accessToken: 'new', refreshToken: 'rt-1', expiresIn: 900 })
    await api.get('/x')
    expect(AxiosHeaders.from(seen[0].headers).get('X-Society-Id')).toBe('society-1')
  })

  it('ends the session when the refresh token is rejected', async () => {
    tokenStore.setTokens({ accessToken: 'old', refreshToken: 'stale', expiresIn: 900 })
    setApiAdapter(adapter)
    const expired = vi.fn()
    const off = sessionEvents.onSessionExpired(expired)
    await expect(api.get('/a')).rejects.toMatchObject({ kind: 'unauthorized' })
    expect(expired).toHaveBeenCalledTimes(1)
    expect(tokenStore.getRefreshToken()).toBeNull()
    off()
  })

  it('keeps the session on network errors during refresh', async () => {
    setApiAdapter(async (config) => {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    })
    await expect(refreshAccessToken()).rejects.toMatchObject({ kind: 'network' })
    expect(tokenStore.getRefreshToken()).toBe('rt-1')
  })
})

describe('toApiError', () => {
  const axiosError = (status: number, data: unknown) =>
    new AxiosError('x', 'ERR', undefined, {}, { data, status, statusText: '', headers: new AxiosHeaders(), config: { headers: new AxiosHeaders() } })

  it('keeps the backend message and field errors for validation failures', () => {
    const e = toApiError(axiosError(400, { success: false, code: 'VALIDATION_FAILED', message: 'Please check the highlighted fields.', errors: [{ field: 'mobile', message: 'Enter a valid 10-digit mobile number' }] }))
    expect(e).toBeInstanceOf(ApiError)
    expect(e.kind).toBe('validation')
    expect(e.fieldErrors.mobile).toBe('Enter a valid 10-digit mobile number')
  })

  it('maps status codes to kinds', () => {
    expect(toApiError(axiosError(403, { code: 'SOCIETY_ACCESS_DENIED', message: 'No access' })).kind).toBe('forbidden')
    expect(toApiError(axiosError(404, null)).kind).toBe('notFound')
    expect(toApiError(axiosError(409, { code: 'RESIDENT_NOT_PENDING', message: 'Handled' })).message).toBe('Handled')
  })

  it('never shows server error details', () => {
    const e = toApiError(axiosError(500, { message: 'NullPointerException at Foo.java:12' }))
    expect(e.kind).toBe('server')
    expect(e.message).not.toContain('NullPointer')
  })

  it('reports network failures', () => {
    expect(toApiError(new AxiosError('Network Error', 'ERR_NETWORK')).kind).toBe('network')
  })
})
