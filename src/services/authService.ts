import type { CurrentUser, OtpChallenge, UpdateProfileRequest } from '@/features/auth/types'
import { api, refreshAccessToken, type TokenPayload } from './apiClient'
import { tokenStore } from './tokenStore'

export const DEFAULT_COUNTRY_CODE = '+91'

/** Authentication calls (auth/controller/AuthController.java, users/controller/UserController.java). */
export const authService = {
  async requestOtp(mobile: string, countryCode = DEFAULT_COUNTRY_CODE): Promise<OtpChallenge> {
    const { data } = await api.post<OtpChallenge>('/auth/request-otp', { mobile, countryCode }, { skipAuth: true })
    return data
  },

  async verifyOtp(input: { mobile: string; otp: string; requestId: string; countryCode?: string }): Promise<CurrentUser> {
    const { data } = await api.post<TokenPayload<CurrentUser>>(
      '/auth/verify-otp',
      { countryCode: DEFAULT_COUNTRY_CODE, ...input },
      { skipAuth: true },
    )
    tokenStore.setTokens(data)
    return data.user
  },

  /** Restores a session after reload using the tab's refresh token. Returns null when there is none. */
  async restoreSession(): Promise<CurrentUser | null> {
    if (!tokenStore.getRefreshToken()) return null
    await refreshAccessToken()
    return authService.me()
  },

  async me(): Promise<CurrentUser> {
    const { data } = await api.get<CurrentUser>('/users/me')
    return data
  },

  async updateProfile(body: UpdateProfileRequest): Promise<CurrentUser> {
    const { data } = await api.patch<CurrentUser>('/users/me', body)
    return data
  },

  /** Best effort: the server revokes the refresh session; local credentials are always cleared. */
  async logout(): Promise<void> {
    const refreshToken = tokenStore.getRefreshToken()
    tokenStore.clear()
    if (!refreshToken) return
    try {
      await api.post('/auth/logout', { refreshToken }, { skipAuth: true })
    } catch {
      // Ignore: the token is already gone locally and expires on the server.
    }
  },
}
