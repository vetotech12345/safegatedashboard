import axios, { type AxiosAdapter, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import { env } from '@/config/env'
import { ApiError, toApiError } from './apiError'
import { tokenStore } from './tokenStore'

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Do not attach the bearer token or try to refresh (auth endpoints). */
    skipAuth?: boolean
    /** Do not send X-Society-Id (platform-wide super-admin calls). */
    noSocietyHeader?: boolean
    /** Internal: request was already retried after a refresh. */
    _retried?: boolean
  }
}

/** Token response shape shared by verify-otp and refresh (auth/dto/AuthDtos.TokenResponse). */
export interface TokenPayload<TUser = unknown> {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
  refreshExpiresIn: number
  user: TUser
}

type Listener<T> = (value: T) => void

/** Hooks the auth store registers so this module stays free of UI/store imports. */
const listeners = {
  sessionExpired: new Set<Listener<ApiError>>(),
  userRefreshed: new Set<Listener<unknown>>(),
}

export const sessionEvents = {
  onSessionExpired(fn: Listener<ApiError>) {
    listeners.sessionExpired.add(fn)
    return () => listeners.sessionExpired.delete(fn)
  },
  onUserRefreshed(fn: Listener<unknown>) {
    listeners.userRefreshed.add(fn)
    return () => listeners.userRefreshed.delete(fn)
  },
}

let societyIdProvider: () => string | null = () => null
/** The selected society is sent as X-Society-Id. The backend validates it on every call. */
export function setSocietyIdProvider(fn: () => string | null) {
  societyIdProvider = fn
}

// Mock mode swaps the transport only: every feature calls the same paths with the same DTOs.
// The condition is written inline so production builds drop the mock chunk entirely.
let adapter: AxiosAdapter | undefined
if (import.meta.env.MODE !== 'production' && import.meta.env.VITE_USE_MOCK === 'true') {
  adapter = async (config) => (await import('@/mocks/mockAdapter')).mockAdapter(config)
}

export const api = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: env.requestTimeoutMs,
  headers: { Accept: 'application/json' },
  ...(adapter ? { adapter } : {}),
})

/** Replace the transport (tests use this to plug in controlled fakes). */
export function setApiAdapter(next: AxiosAdapter | undefined) {
  api.defaults.adapter = next ?? axios.defaults.adapter
}

// ---------------------------------------------------------------- refresh (single flight)

let refreshInFlight: Promise<string> | null = null

/**
 * Exchanges the refresh token once for all concurrent callers. The backend rotates the refresh
 * token; reusing an old one revokes the session, so two parallel refresh calls must never happen.
 */
export function refreshAccessToken(): Promise<string> {
  if (refreshInFlight) return refreshInFlight
  const refreshToken = tokenStore.getRefreshToken()
  if (!refreshToken) {
    return Promise.reject(new ApiError({ kind: 'unauthorized' }))
  }
  refreshInFlight = api
    .post<TokenPayload>('/auth/refresh', { refreshToken }, { skipAuth: true })
    .then(({ data }) => {
      tokenStore.setTokens(data)
      listeners.userRefreshed.forEach((fn) => fn(data.user))
      return data.accessToken
    })
    .catch((error: unknown) => {
      const apiError = toApiError(error)
      // Any 4xx from refresh ends the session. Network / server errors do not.
      if (apiError.status !== null && apiError.status >= 400 && apiError.status < 500) {
        tokenStore.clear()
        listeners.sessionExpired.forEach((fn) => fn(apiError))
        throw new ApiError({ kind: 'unauthorized', status: 401, code: apiError.code, message: apiError.message })
      }
      throw apiError
    })
    .finally(() => {
      refreshInFlight = null
    })
  return refreshInFlight
}

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const societyId = config.noSocietyHeader ? null : societyIdProvider()
  if (societyId && !config.headers.has('X-Society-Id')) {
    config.headers.set('X-Society-Id', societyId)
  }
  if (config.skipAuth) return config
  // After a reload the access token is gone; refresh before the call instead of waiting for a 401.
  if (tokenStore.isAccessTokenStale() && tokenStore.getRefreshToken()) {
    await refreshAccessToken()
  }
  const token = tokenStore.getAccessToken()
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    const apiError = toApiError(error)
    const config = axios.isAxiosError(error) ? (error.config as AxiosRequestConfig | undefined) : undefined
    if (apiError.status === 401 && config && !config.skipAuth && !config._retried && tokenStore.getRefreshToken()) {
      config._retried = true
      await refreshAccessToken()
      return api.request(config)
    }
    if (apiError.status === 401 && config && !config.skipAuth) {
      tokenStore.clear()
      listeners.sessionExpired.forEach((fn) => fn(apiError))
    }
    throw apiError
  },
)

/** Drops empty values so optional filters are not sent as `?q=`. */
export function cleanParams<T extends object>(params: T): Partial<T> {
  const out: Partial<T> = {}
  for (const [key, value] of Object.entries(params) as [keyof T, unknown][]) {
    if (value === undefined || value === null || value === '') continue
    out[key] = value as T[keyof T]
  }
  return out
}
