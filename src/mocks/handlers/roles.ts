// DEVELOPMENT ONLY. Mock of rbac/controller/{Role,StaffAccess}Controller.java: RoleService, RoleAssignmentService and
// RolePolicy, with the same rules, error codes and audit entries as the backend (V13/V14).

import type { RoleType } from '@/features/auth/types'
import {
  activeMemberships,
  audit,
  authenticate,
  currentSocietyId,
  displayName,
  ensureAnotherAdmin,
  hasPermission,
  hasPlatformPermission,
  isStaffRole,
  permissionsIn,
  resolveSocietyId,
  roleOf,
} from '../context'
import type { MembershipRow, MockDb, RoleRow, UserRow } from '../db'
import { bodyOf, fail, MockHttpError, paginate, pageParams, route, type MockRequest } from '../http'
import { newId } from '../prng'
import { PERMISSION_ACTIONS, PERMISSION_MODULES, PERMISSION_SCOPE } from '../rbacData'
import { normalizeMobile, trimToNull, Validator } from '../validate'

const BUILT_IN = new Set(['SUPER_ADMIN', 'SOCIETY_ADMIN', 'RESIDENT', 'GUARD'])
const MAX_CUSTOM_ROLES = 50
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const MSG = {
  notFound: 'This role does not exist.',
  nameTaken: 'A role with this name already exists.',
  escalation: 'You can only grant or remove permissions that you have yourself.',
  selfChange: 'You cannot change your own roles or a role you hold. Ask another administrator.',
  inUse: 'This role is still assigned to people. Remove it from them or deactivate the role instead.',
  limit: 'A society can have at most 50 custom roles. Delete one you no longer use.',
}

const roleNotFound = () => fail.notFound('ROLE_NOT_FOUND', MSG.notFound)
const escalation = () => fail.forbidden('ROLE_ESCALATION', MSG.escalation)
const selfChange = () => fail.forbidden('ROLE_SELF_CHANGE', MSG.selfChange)
const notAssignable = (message: string) => fail.badRequest('ROLE_NOT_ASSIGNABLE', message)
const containsAll = (held: Set<string>, wanted: readonly string[]) => wanted.every((p) => held.has(p))
const isCustom = (role: RoleRow) => role.societyId !== null

// ---------------------------------------------------------------- caller and scope

/** @PreAuthorize("hasAnyRole('SUPER_ADMIN','SOCIETY_STAFF')") on both controllers. */
function staffCaller(db: MockDb, req: MockRequest): UserRow {
  const user = authenticate(db, req)
  if (!user.superAdmin && !activeMemberships(db, user.id).some((m) => isStaffRole(db, m.role))) throw fail.forbidden()
  return user
}

/** AccessService.requestedSocietyId: `societyId` parameter, else X-Society-Id, checked against the caller. */
function requestedSocietyId(db: MockDb, user: UserRow, req: MockRequest): string | null {
  if (req.query.societyId) return resolveSocietyId(db, user, req, req.query.societyId)
  return req.headers['x-society-id']?.trim() ? currentSocietyId(db, user, req) : null
}

/** RolePolicy.viewScope: the society named, else null (platform view) for super admins, else the current society. */
function viewScope(db: MockDb, user: UserRow, req: MockRequest): string | null {
  return requestedSocietyId(db, user, req) ?? (user.superAdmin ? null : currentSocietyId(db, user, req))
}

function requirePermission(db: MockDb, user: UserRow, societyId: string, permission: string) {
  if (!hasPermission(db, user, societyId, permission)) throw fail.forbidden()
}

function requireView(db: MockDb, user: UserRow, societyId: string | null) {
  const allowed = societyId === null ? hasPlatformPermission(db, user, 'ROLE_VIEW') : hasPermission(db, user, societyId, 'ROLE_VIEW')
  if (!allowed) throw fail.forbidden()
}

/** Codes the caller holds in the society; their platform grants (SUPER_ADMIN) when null. */
function callerPermissions(db: MockDb, user: UserRow, societyId: string | null): Set<string> {
  if (societyId === null) return new Set(user.superAdmin ? (roleOf(db, 'SUPER_ADMIN')?.permissions ?? []) : [])
  return permissionsIn(db, user, societyId)
}

function requireHeld(db: MockDb, user: UserRow, societyId: string | null, permissions: readonly string[]) {
  if (!containsAll(callerPermissions(db, user, societyId), permissions)) throw escalation()
}

// ---------------------------------------------------------------- roles

/** A role as seen from `societyId` (null: platform view). Roles the caller cannot see are not found. */
function visible(db: MockDb, user: UserRow, code: string, societyId: string | null): RoleRow {
  const role = roleOf(db, code)
  if (!role) throw roleNotFound()
  const seen = isCustom(role) ? (societyId === null ? user.superAdmin : role.societyId === societyId) : role.type !== 'PLATFORM' || user.superAdmin
  if (!seen) throw roleNotFound()
  return role
}

/** RolePolicy.lockForChange: custom roles of other societies (and the platform role for others) are not found. */
function forChange(db: MockDb, user: UserRow, code: string): RoleRow {
  const role = roleOf(db, code)
  if (!role) throw roleNotFound()
  if (isCustom(role)) {
    if (!user.superAdmin && !activeMemberships(db, user.id).some((m) => m.societyId === role.societyId)) throw roleNotFound()
  } else if (role.type === 'PLATFORM' && !user.superAdmin) {
    throw roleNotFound()
  }
  return role
}

/** Active (or pending) memberships of the role in any society. */
const holders = (db: MockDb, code: string) => db.memberships.filter((m) => m.role === code && m.status === 'ACTIVE').length
const holds = (db: MockDb, userId: string, code: string) => db.memberships.some((m) => m.userId === userId && m.role === code && m.status === 'ACTIVE')

function changeRefusal(db: MockDb, user: UserRow, role: RoleRow): MockHttpError | null {
  if (role.type === 'PLATFORM' || BUILT_IN.has(role.code)) return fail.forbidden('ROLE_READ_ONLY', 'Built-in roles cannot be changed.')
  if (!isCustom(role)) {
    if (!hasPlatformPermission(db, user, 'PLATFORM_ROLE_MANAGE')) {
      return fail.forbidden('ROLE_READ_ONLY', 'Role templates are managed by the platform team. Copy the role to make your own version.')
    }
  } else {
    if (!hasPermission(db, user, role.societyId!, 'ROLE_MANAGE')) return fail.forbidden()
    if (!user.superAdmin && holds(db, user.id, role.code)) return selfChange()
  }
  if (!containsAll(callerPermissions(db, user, role.societyId), role.permissions)) return escalation()
  return null
}

function requireChange(db: MockDb, user: UserRow, role: RoleRow) {
  const refusal = changeRefusal(db, user, role)
  if (refusal) throw refusal
}

/** Why the caller may not give (`adding`) or take away `role` in the society; null when they may. */
function assignRefusal(db: MockDb, user: UserRow, role: RoleRow, societyId: string, adding: boolean): MockHttpError | null {
  if (!hasPermission(db, user, societyId, 'ROLE_ASSIGN')) return fail.forbidden()
  if (role.type !== 'ADMIN') return notAssignable('Only staff roles are given here. Residents and guards are added from their own screens.')
  if (role.code === 'SOCIETY_ADMIN' && !hasPlatformPermission(db, user, 'PLATFORM_ADMIN_MANAGE')) {
    return notAssignable('Society Admins are appointed by the platform team.')
  }
  if (adding && role.status !== 'ACTIVE') return notAssignable('This role is inactive. Activate it first.')
  if (!containsAll(callerPermissions(db, user, societyId), role.permissions)) return escalation()
  return null
}

function requireAssign(db: MockDb, user: UserRow, role: RoleRow, societyId: string, adding: boolean) {
  const refusal = assignRefusal(db, user, role, societyId, adding)
  if (refusal) throw refusal
}

function actions(db: MockDb, user: UserRow, role: RoleRow, societyId: string | null) {
  const change = changeRefusal(db, user, role) === null
  return {
    edit: change,
    changeStatus: change,
    delete: change && isCustom(role) && holders(db, role.code) === 0,
    duplicate: societyId !== null && role.type === 'ADMIN' && hasPermission(db, user, societyId, 'ROLE_MANAGE')
      && containsAll(callerPermissions(db, user, societyId), role.permissions),
    assign: societyId !== null && assignRefusal(db, user, role, societyId, true) === null,
  }
}

/** Templates usable in the society, then its custom roles; with no society every template (platform role included). */
function available(db: MockDb, societyId: string | null): RoleRow[] {
  const rows = societyId === null
    ? db.roles.filter((r) => r.societyId === null)
    : db.roles.filter((r) => (r.societyId === null && r.scope === 'SOCIETY') || r.societyId === societyId)
  return rows.sort((a, b) => Number(isCustom(a)) - Number(isCustom(b)) || a.sortOrder - b.sortOrder || a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
}

/** Active members in the society; with no society, everywhere plus the platform role's holders. */
function memberCount(db: MockDb, code: string, societyId: string | null) {
  const members = db.memberships.filter((m) => m.role === code && m.status === 'ACTIVE' && (societyId === null || m.societyId === societyId)).length
  return members + (societyId === null && code === 'SUPER_ADMIN' ? db.users.filter((u) => u.superAdmin).length : 0)
}

function toSummary(db: MockDb, role: RoleRow, societyId: string | null) {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    description: role.description,
    category: role.category,
    type: role.type,
    societyId: role.societyId,
    system: role.system,
    custom: isCustom(role),
    status: role.status,
    permissionCount: role.permissions.length,
    memberCount: memberCount(db, role.code, societyId),
  }
}

function toRole(db: MockDb, user: UserRow, role: RoleRow, societyId: string | null) {
  const { permissionCount: _count, ...summary } = toSummary(db, role, societyId)
  return {
    ...summary,
    permissions: [...role.permissions].sort(),
    version: role.version,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
    can: actions(db, user, role, societyId),
  }
}

/** Custom roles are shown in their society; templates in the society the request names, if any. */
function responseScope(db: MockDb, user: UserRow, req: MockRequest, role: RoleRow) {
  return isCustom(role) ? role.societyId : requestedSocietyId(db, user, req)
}

function validPermissions(requested: unknown, type: RoleType): string[] {
  const result = new Set<string>()
  for (const raw of Array.isArray(requested) ? requested : []) {
    const code = String(raw).trim().toUpperCase()
    const scope = PERMISSION_SCOPE[code]
    if (!scope) throw fail.field('PERMISSION_NOT_FOUND', 'permissions', `Unknown permission: ${code}`)
    if (type !== 'ADMIN' || scope !== 'SOCIETY') throw fail.field('PERMISSION_NOT_ALLOWED', 'permissions', `${code} cannot be given to a staff role.`)
    result.add(code)
  }
  return [...result].sort()
}

/** Bean validation of CreateRoleRequest / UpdateRoleRequest / DuplicateRoleRequest. */
function validateRole(body: { name?: unknown; description?: unknown; permissions?: unknown }, withPermissions: boolean) {
  const name = typeof body.name === 'string' ? body.name : ''
  const v = new Validator()
    .check(name.trim() !== '', 'name', 'Role name is required')
    .check(name.length >= 2 && name.length <= 80, 'name', 'Keep the name between 2 and 80 characters')
    .maxLength(body.description, 200, 'description', 'Keep the description under 200 characters')
  if (withPermissions) {
    v.check(Array.isArray(body.permissions), 'permissions', 'Choose the permissions')
      .check(!Array.isArray(body.permissions) || body.permissions.length <= 100, 'permissions', 'Choose at most 100 permissions')
  }
  v.done()
}

const cleanName = (raw: unknown) => String(raw).trim().replace(/\s+/g, ' ')
const cleanDescription = (raw: unknown) => trimToNull(raw) ?? ''

/** Another role shown next to it has this name: a template, or a custom role of the society. */
function nameTaken(db: MockDb, name: string, societyId: string | null, exceptCode: string | null) {
  const n = name.toLowerCase()
  return db.roles.some((r) => r.name.toLowerCase() === n && r.code !== exceptCode
    && (societyId === null ? r.societyId === null : r.societyId === null || r.societyId === societyId))
}

function newCode(db: MockDb) {
  for (;;) {
    let code = 'CR_'
    for (let i = 0; i < 10; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
    if (!roleOf(db, code)) return code
  }
}

function createCustom(db: MockDb, user: UserRow, societyId: string, rawName: unknown, rawDescription: unknown, permissions: string[], source: RoleRow | null) {
  requireHeld(db, user, societyId, permissions)
  if (db.roles.filter((r) => r.societyId === societyId).length >= MAX_CUSTOM_ROLES) throw fail.conflict('ROLE_LIMIT', MSG.limit)
  const name = cleanName(rawName)
  if (nameTaken(db, name, societyId, null)) throw fail.field('ROLE_NAME_TAKEN', 'name', MSG.nameTaken, 409)
  const now = new Date().toISOString()
  const role: RoleRow = {
    id: newId(),
    code: newCode(db),
    name,
    description: cleanDescription(rawDescription),
    category: 'CUSTOM',
    type: 'ADMIN',
    scope: 'SOCIETY',
    societyId,
    system: false,
    status: 'ACTIVE',
    sortOrder: 1000,
    permissions: [...new Set(permissions)].sort(),
    version: 0,
    createdAt: now,
    updatedAt: now,
  }
  db.roles.push(role)
  audit(db, societyId, user, source ? 'ROLE_DUPLICATED' : 'ROLE_CREATED', 'ROLE', role.id,
    source ? `Role ${name} created from ${source.name}` : `Role ${name} created`)
  return { status: 201, data: toRole(db, user, role, societyId) }
}

// ---------------------------------------------------------------- people

/** Someone with a membership (current or past) in the society; anyone else is not found. */
function memberOf(db: MockDb, userId: string, societyId: string): UserRow {
  const user = db.users.find((u) => u.id === userId)
  if (!user || !db.memberships.some((m) => m.userId === userId && m.societyId === societyId)) throw fail.notFound('USER_NOT_FOUND', 'This user does not exist.')
  return user
}

/** The person's current roles in the society, in role order. */
function currentRoles(db: MockDb, userId: string, societyId: string) {
  return db.memberships
    .filter((m) => m.userId === userId && m.societyId === societyId && m.status === 'ACTIVE')
    .map((m) => ({ m, r: roleOf(db, m.role)! }))
    .filter(({ r }) => !!r)
    .sort((a, b) => a.r.sortOrder - b.r.sortOrder || a.r.name.toLowerCase().localeCompare(b.r.name.toLowerCase()))
}

const toRoleRef = (r: RoleRow) => ({ code: r.code, name: r.name, type: r.type, custom: isCustom(r), active: r.status === 'ACTIVE' })

const byName = (a: UserRow, b: UserRow) => (a.name ?? a.mobile).toLowerCase().localeCompare((b.name ?? b.mobile).toLowerCase()) || a.id.localeCompare(b.id)

function nameMatches(user: UserRow, q: string | null) {
  return !q || (user.name ?? '').toLowerCase().includes(q) || user.mobile.includes(q)
}

function give(db: MockDb, actor: UserRow, societyId: string, user: UserRow, role: RoleRow): MembershipRow {
  let membership = db.memberships.find((m) => m.societyId === societyId && m.userId === user.id && m.role === role.code)
  if (membership?.status === 'ACTIVE') return membership
  if (membership) {
    membership.status = 'ACTIVE'
    membership.assignedBy = actor.id
  } else {
    membership = { id: newId(), userId: user.id, societyId, role: role.code, status: 'ACTIVE', createdAt: new Date().toISOString(), assignedBy: actor.id }
    db.memberships.push(membership)
  }
  audit(db, societyId, actor, 'ROLE_ASSIGNED', 'USER', user.id, `${role.name} given to ${displayName(user)}`)
  return membership
}

function take(db: MockDb, actor: UserRow, societyId: string, user: UserRow, role: RoleRow, membership: MembershipRow) {
  if (role.code === 'SOCIETY_ADMIN' && membership.status === 'ACTIVE') ensureAnotherAdmin(db, societyId, user.id)
  membership.status = 'INACTIVE'
  audit(db, societyId, actor, 'ROLE_REMOVED', 'USER', user.id, `${role.name} removed from ${displayName(user)}`)
}

function userRolesResponse(db: MockDb, caller: UserRow, user: UserRow, societyId: string) {
  const self = user.id === caller.id
  const held = currentRoles(db, user.id, societyId)
  const holding = new Set(held.map(({ r }) => r.code))
  return {
    userId: user.id,
    name: user.name,
    mobile: user.mobile,
    societyId,
    superAdmin: user.superAdmin,
    roles: held.map(({ m, r }) => ({
      code: r.code,
      name: r.name,
      type: r.type,
      custom: isCustom(r),
      roleActive: r.status === 'ACTIVE',
      status: m.status,
      since: m.createdAt,
      assignedBy: m.assignedBy ?? null,
      removable: !self && assignRefusal(db, caller, r, societyId, false) === null,
    })),
    assignable: self
      ? []
      : available(db, societyId)
          .filter((r) => r.type === 'ADMIN' && r.status === 'ACTIVE' && !holding.has(r.code))
          .filter((r) => assignRefusal(db, caller, r, societyId, true) === null)
          .map(toRoleRef),
  }
}

// ---------------------------------------------------------------- catalogue and roles

route('GET', '/permissions', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = viewScope(db, user, req)
  requireView(db, user, societyId)
  const groups: { code: string; name: string; modules: { code: string; name: string; permissions: unknown[] }[] }[] = []
  for (const module of PERMISSION_MODULES) {
    const items = module.permissions.filter((p) => p.scope !== 'PLATFORM' || user.superAdmin)
    if (!items.length) continue
    let group = groups.find((g) => g.code === module.groupCode)
    if (!group) groups.push((group = { code: module.groupCode, name: module.groupName, modules: [] }))
    group.modules.push({ code: module.code, name: module.name, permissions: items.map((p) => ({ ...p })) })
  }
  return { actions: PERMISSION_ACTIONS, groups }
})

route('GET', '/roles', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = viewScope(db, user, req)
  requireView(db, user, societyId)
  const q = trimToNull(req.query.q)?.toLowerCase() ?? null
  return available(db, societyId)
    .filter((r) => !req.query.type || r.type === req.query.type)
    .filter((r) => !req.query.status || r.status === req.query.status)
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
    .map((r) => toSummary(db, r, societyId))
})

route('GET', '/roles/:code', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = viewScope(db, user, req)
  requireView(db, user, societyId)
  return toRole(db, user, visible(db, user, req.params.code, societyId), societyId)
})

route('POST', '/roles', ({ req, db }) => {
  const user = staffCaller(db, req)
  const body = bodyOf<{ name: string; description: string | null; permissions: string[] }>(req)
  validateRole(body, true)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_MANAGE')
  return createCustom(db, user, societyId, body.name, body.description, validPermissions(body.permissions, 'ADMIN'), null)
})

route('POST', '/roles/:code/duplicate', ({ req, db }) => {
  const user = staffCaller(db, req)
  const body = bodyOf<{ name: string; description: string | null }>(req)
  validateRole(body, false)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_MANAGE')
  const source = visible(db, user, req.params.code, societyId)
  if (source.type !== 'ADMIN') throw fail.badRequest('INVALID_REQUEST', 'Only staff roles can be copied.')
  const description = trimToNull(body.description) === null ? source.description : body.description
  return createCustom(db, user, societyId, body.name, description, source.permissions, source)
})

route('PUT', '/roles/:code', ({ req, db }) => {
  const user = staffCaller(db, req)
  const body = bodyOf<{ name: string; description: string | null; permissions: string[]; version: number | null }>(req)
  validateRole(body, true)
  const role = forChange(db, user, req.params.code)
  requireChange(db, user, role)
  if (body.version !== undefined && body.version !== null && body.version !== role.version) {
    throw fail.conflict('CONCURRENT_UPDATE', 'This item was updated by someone else. Refresh and try again.')
  }
  const wanted = validPermissions(body.permissions, role.type)
  const added = wanted.filter((p) => !role.permissions.includes(p))
  const removed = role.permissions.filter((p) => !wanted.includes(p))
  // Removed permissions are a subset of the role's, which the caller holds (checked above).
  requireHeld(db, user, role.societyId, added)
  const name = cleanName(body.name)
  const description = cleanDescription(body.description)
  if (name.toLowerCase() !== role.name.toLowerCase() && nameTaken(db, name, role.societyId, role.code)) {
    throw fail.field('ROLE_NAME_TAKEN', 'name', MSG.nameTaken, 409)
  }
  const renamed = name !== role.name
  if (renamed || description !== role.description || added.length || removed.length) {
    role.name = name
    role.description = description
    role.permissions = wanted
    role.version += 1
    role.updatedAt = new Date().toISOString()
    const changes = added.length || removed.length ? ` (${added.length} permission(s) added, ${removed.length} removed)` : ''
    audit(db, role.societyId, user, 'ROLE_UPDATED', 'ROLE', role.id, `Role ${name} updated${changes}`)
  }
  return toRole(db, user, role, responseScope(db, user, req, role))
})

route('PATCH', '/roles/:code/status', ({ req, db }) => {
  const user = staffCaller(db, req)
  const body = bodyOf<{ status: RoleRow['status']; reason?: string }>(req)
  if (body.status !== 'ACTIVE' && body.status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  const role = forChange(db, user, req.params.code)
  requireChange(db, user, role)
  if (body.status !== role.status) {
    role.status = body.status
    role.version += 1
    role.updatedAt = new Date().toISOString()
    audit(db, role.societyId, user, 'ROLE_STATUS_CHANGED', 'ROLE', role.id, `Role ${role.name} ${body.status === 'ACTIVE' ? 'activated' : 'deactivated'}`)
  }
  return toRole(db, user, role, responseScope(db, user, req, role))
})

route('DELETE', '/roles/:code', ({ req, db }) => {
  const user = staffCaller(db, req)
  const role = forChange(db, user, req.params.code)
  if (!isCustom(role)) throw fail.forbidden('ROLE_READ_ONLY', 'Built-in roles and templates cannot be deleted. Deactivate the role instead.')
  requireChange(db, user, role)
  if (holders(db, role.code) > 0) throw fail.conflict('ROLE_IN_USE', MSG.inUse)
  // The role goes with its ended memberships; the audit log keeps the history.
  db.memberships = db.memberships.filter((m) => !(m.role === role.code && m.status === 'INACTIVE'))
  db.roles = db.roles.filter((r) => r.code !== role.code)
  audit(db, role.societyId, user, 'ROLE_DELETED', 'ROLE', role.id, `Role ${role.name} deleted`)
  return { status: 204 }
})

// ---------------------------------------------------------------- members

route('GET', '/roles/:code/members', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_VIEW')
  const role = visible(db, user, req.params.code, societyId)
  const { page, size } = pageParams(req)
  const q = trimToNull(req.query.q)?.toLowerCase() ?? null
  const rows = db.memberships
    .filter((m) => m.societyId === societyId && m.role === role.code && m.status === 'ACTIVE')
    .map((m) => ({ m, u: db.users.find((u) => u.id === m.userId)! }))
    .filter(({ u }) => !!u && nameMatches(u, q))
    .sort((a, b) => byName(a.u, b.u))
    .map(({ m, u }) => ({ userId: u.id, name: u.name, mobile: u.mobile, email: u.email, status: m.status, since: m.createdAt, assignedBy: m.assignedBy ?? null }))
  return paginate(rows, page, size)
})

route('POST', '/roles/:code/members', ({ req, db }) => {
  const user = staffCaller(db, req)
  const body = bodyOf<{ userId: string; name: string | null; mobile: string; countryCode: string; email: string | null }>(req)
  new Validator()
    .check(body.name === undefined || body.name === null || (body.name.length >= 2 && body.name.length <= 60), 'name', 'Name must be 2-60 characters')
    .email(body.email)
    .done()
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  const role = visible(db, user, req.params.code, societyId)
  requireAssign(db, user, role, societyId, true)
  let target: UserRow
  if (body.userId) {
    target = memberOf(db, body.userId, societyId)
  } else {
    if (!trimToNull(body.mobile)) throw fail.field('VALIDATION_FAILED', 'mobile', 'Choose a person or enter their mobile number.')
    const mobile = normalizeMobile(body.mobile)
    const existing = db.users.find((u) => u.mobile === mobile)
    if (existing) {
      if (!existing.profileComplete && trimToNull(body.name)) existing.name = body.name!.trim()
      if (!existing.email && trimToNull(body.email)) existing.email = body.email!.trim().toLowerCase()
      target = existing
    } else {
      target = {
        id: newId(),
        name: trimToNull(body.name),
        mobile,
        countryCode: '+91',
        email: trimToNull(body.email)?.toLowerCase() ?? null,
        status: 'ACTIVE',
        superAdmin: false,
        profileComplete: false,
        createdAt: new Date().toISOString(),
      }
      db.users.push(target)
    }
  }
  if (target.id === user.id) throw selfChange()
  const membership = give(db, user, societyId, target, role)
  return {
    status: 201,
    data: { userId: target.id, name: target.name, mobile: target.mobile, email: target.email, status: membership.status, since: membership.createdAt, assignedBy: membership.assignedBy ?? null },
  }
})

route('DELETE', '/roles/:code/members/:userId', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  const role = visible(db, user, req.params.code, societyId)
  requireAssign(db, user, role, societyId, false)
  if (req.params.userId === user.id) throw selfChange()
  const membership = db.memberships.find((m) => m.societyId === societyId && m.userId === req.params.userId && m.role === role.code && m.status !== 'INACTIVE')
  if (!membership) throw fail.notFound('USER_NOT_FOUND', 'This person does not have this role.')
  const target = db.users.find((u) => u.id === membership.userId)
  if (!target) throw fail.notFound('USER_NOT_FOUND', 'This user does not exist.')
  take(db, user, societyId, target, role, membership)
  return { status: 204 }
})

// ---------------------------------------------------------------- staff and people (StaffAccessController)

route('GET', '/staff-members', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_VIEW')
  const { page, size } = pageParams(req)
  const q = trimToNull(req.query.q)?.toLowerCase() ?? null
  const roleCode = trimToNull(req.query.role)?.toUpperCase() ?? null
  const staffRoles = (userId: string) => currentRoles(db, userId, societyId).filter(({ r }) => r.type === 'ADMIN')
  const rows = db.users
    .filter((u) => {
      const roles = staffRoles(u.id)
      return roles.length > 0 && (!roleCode || roles.some(({ r }) => r.code === roleCode)) && nameMatches(u, q)
    })
    .sort(byName)
    .map((u) => ({ userId: u.id, name: u.name, mobile: u.mobile, email: u.email, roles: staffRoles(u.id).map(({ r }) => toRoleRef(r)) }))
  return paginate(rows, page, size)
})

route('GET', '/users/:userId/roles', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_VIEW')
  return userRolesResponse(db, user, memberOf(db, req.params.userId, societyId), societyId)
})

/** Makes `roles` the person's complete set of staff roles; every change is checked before anything is written. */
route('PUT', '/users/:userId/roles', ({ req, db }) => {
  const user = staffCaller(db, req)
  const body = bodyOf<{ roles: string[] }>(req)
  new Validator()
    .check(Array.isArray(body.roles), 'roles', 'roles is required')
    .check(!Array.isArray(body.roles) || body.roles.length <= 20, 'roles', 'Choose at most 20 roles')
    .done()
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_ASSIGN')
  const target = memberOf(db, req.params.userId, societyId)
  if (target.id === user.id) throw selfChange()

  const current = new Map(currentRoles(db, target.id, societyId).filter(({ r }) => r.type === 'ADMIN').map(({ m }) => [m.role, m]))
  const wanted = new Set(body.roles!.map((code) => String(code).trim().toUpperCase()))
  const added = [...wanted].filter((code) => !current.has(code)).sort()
  const removed = [...current.keys()].filter((code) => !wanted.has(code)).sort()
  const roles = new Map<string, RoleRow>()
  for (const code of added) {
    const role = visible(db, user, code, societyId)
    requireAssign(db, user, role, societyId, true)
    roles.set(code, role)
  }
  for (const code of removed) {
    const role = visible(db, user, code, societyId)
    requireAssign(db, user, role, societyId, false)
    roles.set(code, role)
  }
  // All or nothing, like the backend transaction: check the last-admin rule before changing anything.
  if (removed.includes('SOCIETY_ADMIN')) ensureAnotherAdmin(db, societyId, target.id)
  for (const code of removed) take(db, user, societyId, target, roles.get(code)!, current.get(code)!)
  for (const code of added) give(db, user, societyId, target, roles.get(code)!)
  return userRolesResponse(db, user, target, societyId)
})

/** Everything the person may do in the society, with the roles that give each permission. */
route('GET', '/users/:userId/permissions', ({ req, db }) => {
  const user = staffCaller(db, req)
  const societyId = resolveSocietyId(db, user, req, req.query.societyId)
  requirePermission(db, user, societyId, 'ROLE_VIEW')
  const target = memberOf(db, req.params.userId, societyId)
  const grantedBy = new Map<string, string[]>()
  const add = (code: string, name: string) => grantedBy.set(code, [...(grantedBy.get(code) ?? []), name])
  for (const { r } of currentRoles(db, target.id, societyId)) {
    if (r.status === 'ACTIVE') r.permissions.forEach((p) => add(p, r.name))
  }
  if (target.superAdmin) {
    const superAdmin = roleOf(db, 'SUPER_ADMIN')
    superAdmin?.permissions.forEach((p) => add(p, superAdmin.name))
  }
  const permissions = PERMISSION_MODULES.flatMap((module) =>
    module.permissions
      .filter((p) => grantedBy.has(p.code))
      .map((p) => ({ code: p.code, module: module.code, action: p.action, grantedBy: grantedBy.get(p.code)! })),
  )
  return { userId: target.id, societyId, permissions }
})
