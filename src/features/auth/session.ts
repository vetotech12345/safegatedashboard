import type { QueryClient } from '@tanstack/react-query'
import { authService } from '@/services/authService'
import { sessionEvents, setSocietyIdProvider } from '@/services/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'
import { navAllowed, parkingNav, societyNav } from '@/components/layout/navigation'
import { adminMemberships, canUseDashboard, isSuperAdmin, permissionsFor } from '@/utils/permissions'
import type { CurrentUser } from './types'

/**
 * Keeps the selected society consistent with what /users/me says the user may access.
 * A stored society id is a preference, never proof of access.
 */
export function reconcileSociety(user: CurrentUser) {
  const { societyId, selectSociety, clearSociety } = useSocietyStore.getState()
  if (isSuperAdmin(user)) return // may enter any society; existence is checked when the society loads
  const memberships = adminMemberships(user)
  const current = memberships.find((m) => m.societyId === societyId) ?? memberships[0]
  if (current) selectSociety(current.societyId, current.societyName)
  else clearSociety()
}

export class NotAnAdminError extends Error {
  constructor() {
    super('This dashboard is for society and platform administrators. Residents and guards use the MyGateApp mobile app.')
    this.name = 'NotAnAdminError'
  }
}

/** After OTP verification: only admins may continue; anyone else is signed out again. */
export async function completeSignIn(user: CurrentUser) {
  if (!canUseDashboard(user)) {
    await authService.logout()
    throw new NotAnAdminError()
  }
  reconcileSociety(user)
  useAuthStore.getState().setUser(user)
}

export async function signOut(queryClient: QueryClient) {
  await authService.logout()
  queryClient.clear()
  useSocietyStore.getState().clearSociety()
  useAuthStore.getState().setSignedOut()
}

/**
 * Where a signed-in user starts: the platform dashboard for super admins, otherwise the first society page
 * their roles allow (a Treasurer without dashboard access lands on a page they can use).
 */
export function homePathFor(user: CurrentUser | null, societyId: string | null = useSocietyStore.getState().societyId): string {
  if (isSuperAdmin(user)) return '/admin/dashboard'
  const permissions = permissionsFor(user, societyId)
  const first = [...societyNav.items, ...parkingNav.items].find((i) => navAllowed(i, (p) => permissions.has(p)))
  return first?.to ?? '/profile'
}

let initialized = false

/** Wires the API client to the stores and restores the session (once per page load). */
export async function initSession(queryClient: QueryClient) {
  if (initialized) return
  initialized = true

  setSocietyIdProvider(() => useSocietyStore.getState().societyId)

  sessionEvents.onSessionExpired(() => {
    queryClient.clear()
    useAuthStore.getState().markSessionExpired()
  })
  sessionEvents.onUserRefreshed((user) => {
    const u = user as CurrentUser
    const state = useAuthStore.getState()
    if (state.status !== 'signedIn') return
    if (!canUseDashboard(u)) {
      // Admin rights were removed while signed in.
      void signOut(queryClient)
      return
    }
    reconcileSociety(u)
    state.setUser(u)
  })

  try {
    const user = await authService.restoreSession()
    if (user && canUseDashboard(user)) {
      reconcileSociety(user)
      useAuthStore.getState().setUser(user)
    } else {
      if (user) await authService.logout()
      useAuthStore.getState().setSignedOut()
    }
  } catch {
    // Refresh rejected (expired / revoked) or backend unreachable: start signed out.
    useAuthStore.getState().setSignedOut()
    useAuthStore.getState().clearSessionExpired()
  }
}

/** Test helper: allow initSession to run again. */
export function resetSessionForTests() {
  initialized = false
}
