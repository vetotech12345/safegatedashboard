import { Check, Minus } from 'lucide-react'
import { InlineAlert } from '@/components/feedback/States'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { humanize } from '@/utils/format'
import { PLATFORM_PERMISSIONS, ROLE_PERMISSION_MATRIX, SOCIETY_ADMIN_PERMISSIONS } from '@/utils/permissions'

const GROUPS = [
  { title: 'Platform', permissions: [...PLATFORM_PERMISSIONS] },
  { title: 'Society administration', permissions: [...SOCIETY_ADMIN_PERMISSIONS] },
  {
    title: 'Mobile app (residents and guards)',
    permissions: [
      'FLAT_VIEW_OWN', 'RESIDENT_REQUEST', 'FAMILY_MANAGE', 'VISITOR_INVITE', 'VISITOR_DECIDE', 'VISITOR_VIEW_OWN', 'DELIVERY_DECIDE',
      'DELIVERY_VIEW_OWN', 'STAFF_VIEW_OWN', 'COMPLAINT_CREATE', 'COMPLAINT_VIEW_OWN', 'GATE_VISITOR_OPERATE', 'GATE_DELIVERY_OPERATE',
      'GATE_STAFF_OPERATE', 'GATE_LOG_VIEW',
    ],
  },
]

/** Read-only copy of the backend's role grants (migration V8). There is no API for this, and roles cannot be edited. */
export function RolePermissions() {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Role permissions</CardTitle>
          <CardDescription>What each role may do. Defined and enforced by the backend.</CardDescription>
        </div>
      </CardHeader>
      <div className="px-5 pt-3">
        <InlineAlert>
          Static reference copied from the backend migration <code className="text-xs">V8__seed_roles_and_permissions.sql</code>. The backend has
          no endpoint that returns this table, and roles cannot be edited from the dashboard.
        </InlineAlert>
      </div>
      <div className="scrollbar-thin overflow-x-auto px-1 pb-4 pt-3">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Permissions by role</caption>
          <thead>
            <tr className="border-b border-border text-left">
              <th scope="col" className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Permission</th>
              {ROLE_PERMISSION_MATRIX.map((r) => (
                <th key={r.role} scope="col" className="px-3 py-2 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {humanize(r.role)}
                  <span className="block font-normal normal-case">{r.scope === 'PLATFORM' ? 'Platform' : 'Per society'}</span>
                </th>
              ))}
            </tr>
          </thead>
          {GROUPS.map((g) => (
            <tbody key={g.title} className="divide-y divide-border">
              <tr>
                <th colSpan={ROLE_PERMISSION_MATRIX.length + 1} scope="colgroup" className="bg-surface-muted/60 px-4 py-1.5 text-left text-xs font-semibold text-heading">{g.title}</th>
              </tr>
              {g.permissions.map((p) => (
                <tr key={p}>
                  <th scope="row" className="px-4 py-2 text-left font-normal text-foreground">{humanize(p)}</th>
                  {ROLE_PERMISSION_MATRIX.map((r) => (
                    <td key={r.role} className="px-3 py-2 text-center">
                      {r.permissions.includes(p) ? (
                        <Check className="mx-auto size-4 text-success" aria-label="Granted" />
                      ) : (
                        <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label="Not granted" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </Card>
  )
}
