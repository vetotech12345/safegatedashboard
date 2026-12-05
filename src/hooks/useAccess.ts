import { useMemo } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'
import { adminMemberships, isSuperAdmin, permissionsFor, type Permission } from '@/utils/permissions'

/**
 * What the signed-in user may see in the UI, from the permissions in /users/me. This only hides
 * controls; every request is still authorised by the backend.
 */
export function useAccess() {
  const user = useAuthStore((s) => s.user)
  const societyId = useSocietyStore((s) => s.societyId)
  const societyName = useSocietyStore((s) => s.societyName)

  return useMemo(() => {
    const permissions = permissionsFor(user, societyId)
    return {
      user,
      societyId,
      societyName,
      isSuperAdmin: isSuperAdmin(user),
      adminSocieties: adminMemberships(user),
      /** Every permission code the user holds here (also codes this dashboard does not know yet). */
      permissions: permissions as ReadonlySet<string>,
      can: (permission: Permission) => permissions.has(permission),
    }
  }, [user, societyId, societyName])
}
