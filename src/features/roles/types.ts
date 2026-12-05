import type { RoleType } from '@/features/auth/types'
import type { Instant, UUID } from '@/types/api'

/**
 * rbac/dto/RoleDtos.java — the role management API (backend V13/V14).
 * Field names match the Java records exactly.
 */

export type { RoleType }
export type RoleStatus = 'ACTIVE' | 'INACTIVE'
/** PLATFORM (super admin), SOCIETY (staff roles), RESIDENT_APP / GUARD_APP (mobile app abilities, action USE). */
export type PermissionScope = 'PLATFORM' | 'SOCIETY' | 'RESIDENT_APP' | 'GUARD_APP'

/** GET /permissions — the permission matrix. `actions` are the matrix columns, in order. */
export interface PermissionCatalog {
  actions: string[]
  groups: PermissionGroup[]
}

export interface PermissionGroup {
  code: string
  name: string
  modules: PermissionModule[]
}

export interface PermissionModule {
  code: string
  name: string
  permissions: PermissionItem[]
}

export interface PermissionItem {
  code: string
  action: string
  scope: PermissionScope
  description: string
}

/** GET /roles — `system`: a template shipped with the platform; `custom`: created by the society. */
export interface RoleSummary {
  id: UUID
  code: string
  name: string
  description: string | null
  category: string
  type: RoleType
  societyId: UUID | null
  system: boolean
  custom: boolean
  status: RoleStatus
  permissionCount: number
  /** Active members in the society (platform-wide in the super admin view). */
  memberCount: number
}

/** What the caller may do with the role. The server checks again on every request. */
export interface RoleActions {
  edit: boolean
  changeStatus: boolean
  delete: boolean
  duplicate: boolean
  assign: boolean
}

export interface Role extends Omit<RoleSummary, 'permissionCount'> {
  permissions: string[]
  version: number
  createdAt: Instant | null
  updatedAt: Instant | null
  can: RoleActions
}

export interface RoleListQuery {
  q?: string
  type?: RoleType
  status?: RoleStatus
}

export interface CreateRoleRequest {
  name: string
  description: string | null
  permissions: string[]
}

export interface UpdateRoleRequest extends CreateRoleRequest {
  /** Version from the last read; a stale version is refused with 409 CONCURRENT_UPDATE. */
  version: number
}

export interface DuplicateRoleRequest {
  name: string
  description: string | null
}

export interface RoleMember {
  userId: UUID
  name: string | null
  mobile: string
  email: string | null
  status: string
  since: Instant | null
  assignedBy: UUID | null
}

/** POST /roles/{code}/members — someone already in the society (`userId`) or a person identified by mobile number. */
export interface AssignRoleRequest {
  userId?: UUID
  name?: string | null
  mobile?: string
  countryCode?: string
  email?: string | null
}

export interface RoleRef {
  code: string
  name: string
  type: RoleType
  custom: boolean
  active: boolean
}

/** GET /staff-members — someone holding at least one staff role in the society. */
export interface StaffMember {
  userId: UUID
  name: string | null
  mobile: string
  email: string | null
  roles: RoleRef[]
}

export interface StaffQuery {
  q?: string
  role?: string
  page?: number
  size?: number
}

/** `removable`: the caller may take this role away (staff roles only). */
export interface UserRole {
  code: string
  name: string
  type: RoleType
  custom: boolean
  roleActive: boolean
  status: string
  since: Instant | null
  assignedBy: UUID | null
  removable: boolean
}

export interface UserRoles {
  userId: UUID
  name: string | null
  mobile: string
  societyId: UUID
  superAdmin: boolean
  roles: UserRole[]
  /** Active staff roles the person does not hold yet and the caller may give them (empty for yourself). */
  assignable?: RoleRef[]
}

/** `grantedBy`: names of the person's roles that give this permission. */
export interface EffectivePermission {
  code: string
  module: string
  action: string
  grantedBy: string[]
}

export interface UserPermissions {
  userId: UUID
  societyId: UUID
  permissions: EffectivePermission[]
}

/** Which list a page shows: a society's roles, or the platform's templates (super admin, no society header). */
export type RoleScope = 'society' | 'platform'
