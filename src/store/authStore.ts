import { create } from 'zustand'
import type { CurrentUser } from '@/features/auth/types'

export type AuthStatus = 'checking' | 'signedIn' | 'signedOut'

interface AuthState {
  status: AuthStatus
  user: CurrentUser | null
  /** Set when the backend ends the session (refresh rejected); shows the session-expired dialog. */
  sessionExpired: boolean
  setUser: (user: CurrentUser) => void
  setSignedOut: () => void
  markSessionExpired: () => void
  clearSessionExpired: () => void
}

/** Minimal global auth state. Server data lives in TanStack Query, not here. */
export const useAuthStore = create<AuthState>()((set) => ({
  status: 'checking',
  user: null,
  sessionExpired: false,
  setUser: (user) => set({ user, status: 'signedIn', sessionExpired: false }),
  setSignedOut: () => set({ user: null, status: 'signedOut' }),
  markSessionExpired: () => set((s) => ({ sessionExpired: s.status === 'signedIn', user: null, status: 'signedOut' })),
  clearSessionExpired: () => set({ sessionExpired: false }),
}))
