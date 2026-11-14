import { useMemo } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'
import { adminMemberships, isSuperAdmin, permissionsFor, type Permission } from '@/utils/permissions'

/**
 * What the signed-in admin may see in the UI. This only hides controls; every request is
 * still authorised by the backend.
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
      can: (permission: Permission) => permissions.has(permission),
    }
  }, [user, societyId, societyName])
}
