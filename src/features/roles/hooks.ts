import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { rolesApi } from './api'
import type {
  AssignRoleRequest,
  CreateRoleRequest,
  DuplicateRoleRequest,
  RoleListQuery,
  RoleScope,
  RoleStatus,
  StaffQuery,
  UpdateRoleRequest,
} from './types'

/** Platform queries do not depend on the selected society. */
function useScopeKey(scope: RoleScope) {
  const societyId = useSocietyStore((s) => s.societyId)
  return { societyId, key: scope === 'platform' ? 'platform' : societyId, enabled: scope === 'platform' || !!societyId }
}

export const roleKeys = {
  all: ['roles'] as const,
  catalog: (key: string | null) => ['roles', key, 'catalog'] as const,
  list: (key: string | null, q: RoleListQuery) => ['roles', key, 'list', q] as const,
  detail: (key: string | null, code: string) => ['roles', key, 'detail', code] as const,
  members: (key: string | null, code: string, q: object) => ['roles', key, 'members', code, q] as const,
  staff: (key: string | null, q: StaffQuery) => ['roles', key, 'staff', q] as const,
  userRoles: (key: string | null, userId: string) => ['roles', key, 'user-roles', userId] as const,
  userPermissions: (key: string | null, userId: string) => ['roles', key, 'user-permissions', userId] as const,
}

export function usePermissionCatalog(scope: RoleScope) {
  const { key, enabled } = useScopeKey(scope)
  return useQuery({
    queryKey: roleKeys.catalog(key),
    queryFn: ({ signal }) => rolesApi.catalog(scope, signal),
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useRoles(scope: RoleScope, query: RoleListQuery = {}, options: { enabled?: boolean } = {}) {
  const { key, enabled } = useScopeKey(scope)
  return useQuery({
    queryKey: roleKeys.list(key, query),
    queryFn: ({ signal }) => rolesApi.list(scope, query, signal),
    placeholderData: keepPreviousData,
    enabled: enabled && options.enabled !== false,
  })
}

export function useRole(scope: RoleScope, code: string | undefined) {
  const { key, enabled } = useScopeKey(scope)
  return useQuery({
    queryKey: roleKeys.detail(key, code ?? ''),
    queryFn: ({ signal }) => rolesApi.get(scope, code!, signal),
    enabled: enabled && !!code,
  })
}

export function useRoleMembers(code: string | undefined, query: { q?: string; page?: number; size?: number }, options: { enabled?: boolean } = {}) {
  const { key, enabled } = useScopeKey('society')
  return useQuery({
    queryKey: roleKeys.members(key, code ?? '', query),
    queryFn: ({ signal }) => rolesApi.members(code!, query, signal),
    placeholderData: keepPreviousData,
    enabled: enabled && !!code && options.enabled !== false,
  })
}

export function useStaffMembers(query: StaffQuery) {
  const { key, enabled } = useScopeKey('society')
  return useQuery({
    queryKey: roleKeys.staff(key, query),
    queryFn: ({ signal }) => rolesApi.staff(query, signal),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useUserRoles(userId: string | undefined, options: { enabled?: boolean } = {}) {
  const { key, enabled } = useScopeKey('society')
  return useQuery({
    queryKey: roleKeys.userRoles(key, userId ?? ''),
    queryFn: ({ signal }) => rolesApi.userRoles(userId!, signal),
    enabled: enabled && !!userId && options.enabled !== false,
  })
}

export function useUserPermissions(userId: string | undefined) {
  const { key, enabled } = useScopeKey('society')
  return useQuery({
    queryKey: roleKeys.userPermissions(key, userId ?? ''),
    queryFn: ({ signal }) => rolesApi.userPermissions(userId!, signal),
    enabled: enabled && !!userId,
  })
}

/**
 * After a change: reload role data and the audit log. The signed-in user's own permissions never change
 * through their own actions (nobody edits a role they hold or their own roles), so /users/me stays valid.
 */
function useInvalidateRoles() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: roleKeys.all })
    qc.invalidateQueries({ queryKey: ['audit'] })
  }
}

export function useCreateRole() {
  const invalidate = useInvalidateRoles()
  return useMutation({ mutationFn: (body: CreateRoleRequest) => rolesApi.create(body), onSuccess: invalidate })
}

export function useUpdateRole(scope: RoleScope) {
  const invalidate = useInvalidateRoles()
  return useMutation({
    mutationFn: ({ code, body }: { code: string; body: UpdateRoleRequest }) => rolesApi.update(scope, code, body),
    onSuccess: invalidate,
  })
}

export function useSetRoleStatus(scope: RoleScope) {
  const invalidate = useInvalidateRoles()
  return useMutation({
    mutationFn: ({ code, status }: { code: string; status: RoleStatus }) => rolesApi.setStatus(scope, code, status),
    onSuccess: invalidate,
  })
}

export function useDeleteRole() {
  const invalidate = useInvalidateRoles()
  return useMutation({ mutationFn: (code: string) => rolesApi.remove(code), onSuccess: invalidate })
}

export function useDuplicateRole() {
  const invalidate = useInvalidateRoles()
  return useMutation({
    mutationFn: ({ code, body }: { code: string; body: DuplicateRoleRequest }) => rolesApi.duplicate(code, body),
    onSuccess: invalidate,
  })
}

export function useAssignRole() {
  const invalidate = useInvalidateRoles()
  return useMutation({
    mutationFn: ({ code, body }: { code: string; body: AssignRoleRequest }) => rolesApi.assign(code, body),
    onSuccess: invalidate,
  })
}

export function useUnassignRole() {
  const invalidate = useInvalidateRoles()
  return useMutation({
    mutationFn: ({ code, userId }: { code: string; userId: string }) => rolesApi.unassign(code, userId),
    onSuccess: invalidate,
  })
}

export function useSetUserRoles() {
  const invalidate = useInvalidateRoles()
  return useMutation({
    mutationFn: ({ userId, roles }: { userId: string; roles: string[] }) => rolesApi.setUserRoles(userId, roles),
    onSuccess: invalidate,
  })
}
