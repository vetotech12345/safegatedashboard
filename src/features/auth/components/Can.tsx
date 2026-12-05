import type { ReactNode } from 'react'
import { useAccess } from '@/hooks/useAccess'
import type { Permission } from '@/utils/permissions'

/**
 * Renders `children` only when the user holds the permission in the selected society (or any of `anyOf`).
 * A UI hint only: the backend authorises every request.
 */
export function Can({ permission, anyOf, fallback = null, children }: {
  permission?: Permission
  anyOf?: readonly Permission[]
  fallback?: ReactNode
  children: ReactNode
}) {
  const { can } = useAccess()
  const allowed = (!permission || can(permission)) && (!anyOf || anyOf.some((p) => can(p)))
  return <>{allowed ? children : fallback}</>
}
