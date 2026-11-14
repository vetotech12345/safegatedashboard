import { NotAvailable } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AdminList } from '@/features/societies/components/AdminList'
import { useSocieties } from '@/features/societies/hooks'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { RolePermissions } from '../components/RolePermissions'

/** Super admin: society administrators per society, plus the role matrix. */
export function PlatformUsersPage() {
  const list = useListParams()
  const societies = useSocieties({ size: 100, sort: 'name,asc' })
  const tab = list.filters.tab === 'roles' ? 'roles' : 'admins'
  const societyId = list.filters.society ?? societies.data?.content[0]?.id
  const society = societies.data?.content.find((s) => s.id === societyId)

  return (
    <>
      <PageHeader title="Users & Permissions" description="Assign society administrators and review what each role can do." />
      <Tabs value={tab} onValueChange={(v) => list.setFilter('tab', v === 'admins' ? undefined : v)}>
        <TabsList className="mb-4">
          <TabsTrigger value="admins">Society administrators</TabsTrigger>
          <TabsTrigger value="roles">Role permissions</TabsTrigger>
        </TabsList>
        <TabsContent value="admins" className="mt-0 space-y-4">
          <Card className="flex flex-wrap items-center gap-3 p-4">
            <label htmlFor="admins-society" className="text-sm font-medium text-heading">Society</label>
            <Select
              id="admins-society"
              className="w-full sm:w-80"
              value={societyId ?? ''}
              onChange={(e) => list.setFilter('society', e.target.value)}
              options={(societies.data?.content ?? []).map((s) => ({ value: s.id, label: `${s.name} · ${s.city}${s.status === 'INACTIVE' ? ' (inactive)' : ''}` }))}
              placeholder={societies.isLoading ? 'Loading…' : 'Select a society'}
            />
          </Card>
          {society && <AdminList societyId={society.id} societyName={society.name} />}
          <NotAvailable title="All administrators in one list is not available">
            The backend lists administrators per society only, and editing another administrator's name or email has no endpoint yet.
          </NotAvailable>
        </TabsContent>
        <TabsContent value="roles" className="mt-0">
          <RolePermissions />
        </TabsContent>
      </Tabs>
    </>
  )
}

/** Society admin: who administers this society (read-only unless super admin) and the role matrix. */
export function SocietyUsersPage() {
  const { societyId, societyName, isSuperAdmin } = useAccess()
  return (
    <>
      <PageHeader
        title="Users & Permissions"
        description={isSuperAdmin ? 'Administrators of this society.' : 'Administrators of this society. Only a platform administrator can add or remove administrators.'}
      />
      <div className="space-y-4">
        {societyId && <AdminList societyId={societyId} societyName={societyName ?? 'this society'} />}
        <RolePermissions />
      </div>
    </>
  )
}
