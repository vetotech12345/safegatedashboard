/**
 * Where the session credentials live.
 *
 * The backend issues bearer tokens only (no HttpOnly cookie session; CORS has allowCredentials=false).
 * - Access token (15 min): memory only. Never written to any storage.
 * - Refresh token (rotating): sessionStorage, so a reload restores the session in the same tab.
 *   It is cleared when the tab closes, on logout and when refresh fails. Never localStorage.
 *
 * See docs/MISSING_BACKEND_APIS.md #2 for the safer cookie-based alternative.
 */
const REFRESH_KEY = 'mg.rt'

let accessToken: string | null = null
let accessTokenExpiresAt = 0

function safeSession(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export const tokenStore = {
  getAccessToken(): string | null {
    return accessToken
  },
  /** True when the access token is missing or expires within 20 seconds. */
  isAccessTokenStale(): boolean {
    return !accessToken || Date.now() > accessTokenExpiresAt - 20_000
  },
  getRefreshToken(): string | null {
    return safeSession()?.getItem(REFRESH_KEY) ?? null
  },
  setTokens(tokens: { accessToken: string; refreshToken: string; expiresIn: number }) {
    accessToken = tokens.accessToken
    accessTokenExpiresAt = Date.now() + tokens.expiresIn * 1000
    safeSession()?.setItem(REFRESH_KEY, tokens.refreshToken)
  },
  clear() {
    accessToken = null
    accessTokenExpiresAt = 0
    safeSession()?.removeItem(REFRESH_KEY)
  },
}
