import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type {
  AssignRoleRequest,
  CreateRoleRequest,
  DuplicateRoleRequest,
  PermissionCatalog,
  Role,
  RoleListQuery,
  RoleMember,
  RoleScope,
  RoleStatus,
  RoleSummary,
  StaffMember,
  StaffQuery,
  UpdateRoleRequest,
  UserPermissions,
  UserRoles,
} from './types'

/** The platform view (role templates) is read without X-Society-Id; the backend only allows that for super admins. */
const scoped = (scope: RoleScope) => (scope === 'platform' ? { noSocietyHeader: true } : {})
const path = (code: string) => `/roles/${encodeURIComponent(code)}`

/** rbac/controller/RoleController.java and rbac/controller/StaffAccessController.java */
export const rolesApi = {
  catalog: (scope: RoleScope, signal?: AbortSignal) =>
    api.get<PermissionCatalog>('/permissions', { signal, ...scoped(scope) }).then((r) => r.data),
  list: (scope: RoleScope, query: RoleListQuery, signal?: AbortSignal) =>
    api.get<RoleSummary[]>('/roles', { params: cleanParams(query), signal, ...scoped(scope) }).then((r) => r.data),
  get: (scope: RoleScope, code: string, signal?: AbortSignal) =>
    api.get<Role>(path(code), { signal, ...scoped(scope) }).then((r) => r.data),
  create: (body: CreateRoleRequest) => api.post<Role>('/roles', body).then((r) => r.data),
  update: (scope: RoleScope, code: string, body: UpdateRoleRequest) =>
    api.put<Role>(path(code), body, scoped(scope)).then((r) => r.data),
  setStatus: (scope: RoleScope, code: string, status: RoleStatus) =>
    api.patch<Role>(`${path(code)}/status`, { status }, scoped(scope)).then((r) => r.data),
  remove: (code: string) => api.delete(path(code)).then(() => undefined),
  duplicate: (code: string, body: DuplicateRoleRequest) => api.post<Role>(`${path(code)}/duplicate`, body).then((r) => r.data),
  members: (code: string, query: { q?: string; page?: number; size?: number }, signal?: AbortSignal) =>
    api.get<Page<RoleMember>>(`${path(code)}/members`, { params: cleanParams(query), signal }).then((r) => r.data),
  assign: (code: string, body: AssignRoleRequest) => api.post<RoleMember>(`${path(code)}/members`, body).then((r) => r.data),
  unassign: (code: string, userId: string) => api.delete(`${path(code)}/members/${userId}`).then(() => undefined),
  staff: (query: StaffQuery, signal?: AbortSignal) =>
    api.get<Page<StaffMember>>('/staff-members', { params: cleanParams(query), signal }).then((r) => r.data),
  userRoles: (userId: string, signal?: AbortSignal) => api.get<UserRoles>(`/users/${userId}/roles`, { signal }).then((r) => r.data),
  setUserRoles: (userId: string, roles: string[]) => api.put<UserRoles>(`/users/${userId}/roles`, { roles }).then((r) => r.data),
  userPermissions: (userId: string, signal?: AbortSignal) =>
    api.get<UserPermissions>(`/users/${userId}/permissions`, { signal }).then((r) => r.data),
}
