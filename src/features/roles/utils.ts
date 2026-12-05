import type { BuiltInRole } from '@/features/auth/types'
import type { PermissionCatalog, PermissionItem, PermissionModule, PermissionScope, RoleSummary, RoleType } from './types'

const BUILT_IN: readonly string[] = ['SUPER_ADMIN', 'SOCIETY_ADMIN', 'RESIDENT', 'GUARD'] satisfies BuiltInRole[]

export type RoleKind = 'builtIn' | 'template' | 'custom'

/** Built-in roles cannot be changed; templates are shared by every society (super admin edits them); custom roles belong to one society. */
export function roleKind(role: Pick<RoleSummary, 'code' | 'custom'>): RoleKind {
  if (role.custom) return 'custom'
  return BUILT_IN.includes(role.code) ? 'builtIn' : 'template'
}

/** Every permission of the catalogue with its module, in catalogue order. */
export function catalogEntries(catalog: PermissionCatalog): { module: PermissionModule; permission: PermissionItem; group: string }[] {
  return catalog.groups.flatMap((g) => g.modules.flatMap((m) => m.permissions.map((p) => ({ module: m, permission: p, group: g.name }))))
}

/** Sorts permission codes in catalogue order (unknown codes last), so forms send and show a stable order. */
export function inCatalogOrder(catalog: PermissionCatalog | undefined, codes: Iterable<string>): string[] {
  const set = new Set(codes)
  if (!catalog) return [...set].sort()
  const ordered = catalogEntries(catalog).map((e) => e.permission.code).filter((c) => set.has(c))
  const known = new Set(ordered)
  return [...ordered, ...[...set].filter((c) => !known.has(c)).sort()]
}

/** Which catalogue scopes make up a role's permissions (app roles also hold a few society permissions such as NOTICE_READ). */
export function scopesForRole(type: RoleType): PermissionScope[] {
  switch (type) {
    case 'RESIDENT':
      return ['RESIDENT_APP', 'SOCIETY']
    case 'GUARD':
      return ['GUARD_APP', 'SOCIETY']
    case 'PLATFORM':
      return ['PLATFORM', 'SOCIETY']
    default:
      return ['SOCIETY']
  }
}
