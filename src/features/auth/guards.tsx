import { Navigate, Outlet, useLocation } from 'react-router'
import { useAccess } from '@/hooks/useAccess'
import { useAuthStore } from '@/store/authStore'
import type { Permission } from '@/utils/permissions'
import { AuthLoadingScreen } from './components/AuthLoadingScreen'
import { homePathFor } from './session'

/**
 * Route guards improve navigation only. The backend authorises every request
 * (403 / 404 for anything outside the admin's role or society).
 */
export function RequireAuth() {
  const status = useAuthStore((s) => s.status)
  const location = useLocation()
  if (status === 'checking') return <AuthLoadingScreen />
  if (status === 'signedOut') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

/** Pages for signed-out users (login): signed-in admins go to their home. */
export function RedirectIfSignedIn() {
  const status = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  if (status === 'checking') return <AuthLoadingScreen />
  if (status === 'signedIn') return <Navigate to={homePathFor(user)} replace />
  return <Outlet />
}

export function RequireSuperAdmin() {
  const { isSuperAdmin } = useAccess()
  if (!isSuperAdmin) return <Navigate to="/unauthorized" replace />
  return <Outlet />
}

/** Section guard (e.g. parking): users without the permission in the selected society are sent to "Access denied". */
export function RequirePermission({ permission }: { permission: Permission }) {
  const { can } = useAccess()
  if (!can(permission)) return <Navigate to="/unauthorized" replace />
  return <Outlet />
}

export function HomeRedirect() {
  const user = useAuthStore((s) => s.user)
  return <Navigate to={homePathFor(user)} replace />
}
