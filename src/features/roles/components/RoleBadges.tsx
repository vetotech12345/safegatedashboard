import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Badge } from '@/components/ui/badge'
import type { RoleSummary } from '../types'
import { roleKind } from '../utils'

const KINDS = {
  builtIn: { label: 'Built-in', tone: 'neutral', hint: 'Part of every installation. Cannot be changed.' },
  template: { label: 'Template', tone: 'primary', hint: 'Shared by all societies and kept up to date by the platform team. Copy it to make your own version.' },
  custom: { label: 'Custom', tone: 'accent', hint: 'Created by this society.' },
} as const

export function RoleKindBadge({ role }: { role: Pick<RoleSummary, 'code' | 'custom'> }) {
  const kind = KINDS[roleKind(role)]
  return <Badge tone={kind.tone} title={kind.hint}>{kind.label}</Badge>
}

export function RoleStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} labels={{ ACTIVE: 'Active', INACTIVE: 'Inactive' }} />
}

/** A role a person holds, as a compact badge; inactive roles are struck through (they grant nothing). */
export function RoleChip({ name, active = true, custom = false }: { name: string; active?: boolean; custom?: boolean }) {
  return (
    <Badge tone={active ? (custom ? 'accent' : 'primary') : 'neutral'} className={active ? undefined : 'line-through'} title={active ? undefined : 'This role is inactive and grants nothing'}>
      {name}
    </Badge>
  )
}
