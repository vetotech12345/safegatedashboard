import { Building2 } from 'lucide-react'
import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router'
import { PageSkeleton } from '@/components/feedback/States'
import { SocietySwitcher } from '@/components/layout/SocietySwitcher'
import { useAccess } from '@/hooks/useAccess'
import { toApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { useSociety } from '../hooks'

/**
 * Society-scoped routes need a selected society the user may access.
 * - Society admins: the selection was reconciled with /users/me memberships at sign-in.
 * - Super admins: may enter any society; a stale or deleted id is cleared when the backend says 404.
 */
export function RequireSociety() {
  const { isSuperAdmin, adminSocieties, societyId } = useAccess()
  const clearSociety = useSocietyStore((s) => s.clearSociety)
  const selectSociety = useSocietyStore((s) => s.selectSociety)
  const society = useSociety(isSuperAdmin ? societyId : null)

  const notFound = society.isError && toApiError(society.error).kind === 'notFound'
  useEffect(() => {
    if (notFound) clearSociety()
  }, [notFound, clearSociety])

  // Keep the stored name in sync with the backend (renames).
  useEffect(() => {
    if (society.data && society.data.id === societyId) selectSociety(society.data.id, society.data.name)
  }, [society.data, societyId, selectSociety])

  if (!isSuperAdmin && adminSocieties.length === 0) return <Navigate to="/unauthorized" replace />

  if (!societyId) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Building2 className="size-6" />
        </div>
        <h1 className="text-lg font-semibold">Choose a society</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Society pages show one society at a time. Pick the society you want to manage.
        </p>
        <div className="mt-6 text-left">
          <SocietySwitcher />
        </div>
      </div>
    )
  }

  if (isSuperAdmin && society.isLoading) return <PageSkeleton />
  return <Outlet />
}
