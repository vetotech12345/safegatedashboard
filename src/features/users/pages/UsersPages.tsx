import { Link } from 'react-router'
import { InlineAlert, NotAvailable } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { AdminList } from '@/features/societies/components/AdminList'
import { useSocieties } from '@/features/societies/hooks'
import { useListParams } from '@/hooks/useListParams'

/**
 * Super admin: Society Admins per society. What each role may do is on "Role templates" (/admin/roles);
 * other staff roles are given inside a society on "Team & access".
 */
export function PlatformUsersPage() {
  const list = useListParams()
  const societies = useSocieties({ size: 100, sort: 'name,asc' })
  const societyId = list.filters.society ?? societies.data?.content[0]?.id
  const society = societies.data?.content.find((s) => s.id === societyId)

  return (
    <>
      <PageHeader title="Users & Permissions" description="Appoint and remove the Society Admins of each society." />
      <div className="space-y-4">
        <InlineAlert>
          What each role may do is managed on{' '}
          <Link to="/admin/roles" className="font-medium text-primary hover:underline">Role templates</Link>. Other staff roles
          (Treasurer, Helpdesk Manager, custom roles) are given inside a society on its Team &amp; access page.
        </InlineAlert>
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
      </div>
    </>
  )
}
