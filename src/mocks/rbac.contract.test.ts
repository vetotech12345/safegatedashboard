// Role management in mock mode must follow the backend's rules (RolePolicy / RoleService / RoleAssignmentService):
// tenant isolation, no privilege escalation, no self-change, read-only built-in roles and templates, and the last
// Society Admin guard. Otherwise mock mode would hide authorization bugs. These tests go through the real API modules.
import { beforeEach, describe, expect, it } from 'vitest'
import { complaintsApi } from '@/features/complaints/api'
import { noticesApi } from '@/features/notices/api'
import { vehiclesApi } from '@/features/parking/api'
import { reportsApi } from '@/features/reports/api'
import { rolesApi } from '@/features/roles/api'
import { societiesApi } from '@/features/societies/api'
import { api } from '@/services/apiClient'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import type { MockDb } from './db'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const userBy = (mobile: string) => db.users.find((u) => u.mobile === mobile)!
/** Greenwood's custom role in the seed, held by Neha Sharma (also a resident). */
const GYM = 'CR_GYMK7Q2WPA'
const NEHA = '9876500004'

beforeEach(() => {
  db = setupMockApi()
})

describe('/users/me', () => {
  it('describes staff roles and their permissions per society', async () => {
    const me = await signInAs(DEMO.treasurer)
    const gw = society('GREENWOOD').id
    expect(me.memberships).toEqual([expect.objectContaining({ societyId: gw, role: 'TREASURER', roleName: 'Treasurer', roleType: 'ADMIN' })])
    expect(me.societyPermissions?.[gw]).toEqual(expect.arrayContaining(['BILL_CREATE', 'BILL_WAIVE', 'PARKING_PAYMENT_MANAGE', 'AUDIT_VIEW']))
    expect(me.societyPermissions?.[gw]).not.toContain('COMPLAINT_VIEW')
    expect(me.platformPermissions).toEqual([])
    expect(useSocietyStore.getState().societyId).toBe(gw)
  })

  it('keeps the mobile app role of someone who is a resident and holds a staff role', async () => {
    const me = await signInAs(NEHA)
    expect(me.role).toBe('RESIDENT')
    expect(me.memberships.map((m) => m.role)).toEqual(expect.arrayContaining(['RESIDENT', GYM]))
  })
})

describe('permission checks on society APIs', () => {
  it('lets a Treasurer use finance, reports and the audit log, but not complaints, guards or roles', async () => {
    await signInAs(DEMO.treasurer)
    await expect(api.get('/parking/payments')).resolves.toBeTruthy()
    await expect(api.get('/admin/dashboard')).resolves.toBeTruthy()
    await expect(api.get('/audit-logs')).resolves.toBeTruthy()
    await expect(api.get('/complaints')).rejects.toMatchObject({ status: 403, code: 'ACCESS_DENIED' })
    await expect(api.get('/guards')).rejects.toMatchObject({ status: 403 })
    await expect(rolesApi.list('society', {})).rejects.toMatchObject({ status: 403 })
    await expect(societiesApi.update(society('GREENWOOD').id, {} as never)).rejects.toMatchObject({ status: 403 })
  })

  it('refuses role management to residents and guards', async () => {
    // Residents cannot sign in to the dashboard, so reuse a session for one (the API must refuse them anyway).
    await signInAs(DEMO.greenwoodAdmin)
    db.sessions.at(-1)!.userId = userBy(DEMO.resident).id
    await expect(rolesApi.list('society', {})).rejects.toMatchObject({ status: 403, code: 'ACCESS_DENIED' })
  })
})

describe('role visibility and tenant isolation', () => {
  it('shows a society its templates and its own custom roles only', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const roles = await rolesApi.list('society', {})
    expect(roles.map((r) => r.code)).toEqual(expect.arrayContaining(['SOCIETY_ADMIN', 'TREASURER', 'RESIDENT', GYM]))
    expect(roles.map((r) => r.code)).not.toContain('SUPER_ADMIN')
    expect(roles.at(-1)).toMatchObject({ code: GYM, custom: true, system: false, memberCount: 1, permissionCount: 10 })
    expect(roles.find((r) => r.code === 'SOCIETY_ADMIN')?.memberCount).toBe(2)

    await signInAs(DEMO.lakeviewAdmin)
    expect((await rolesApi.list('society', {})).map((r) => r.code)).not.toContain(GYM)
    await expect(rolesApi.get('society', GYM)).rejects.toMatchObject({ status: 404, code: 'ROLE_NOT_FOUND' })
    await expect(rolesApi.members(GYM, {})).rejects.toMatchObject({ status: 404, code: 'ROLE_NOT_FOUND' })
    await expect(rolesApi.userRoles(userBy(NEHA).id)).rejects.toMatchObject({ status: 404, code: 'USER_NOT_FOUND' })
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    await expect(rolesApi.get('society', GYM)).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })

  it('hides platform permissions and the platform role from society admins', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const catalog = await rolesApi.catalog('society')
    expect(catalog.groups.map((g) => g.code)).not.toContain('PLATFORM')
    expect(catalog.actions).toEqual(['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT', 'ASSIGN', 'MANAGE', 'USE'])
    await expect(rolesApi.get('society', 'SUPER_ADMIN')).rejects.toMatchObject({ status: 404, code: 'ROLE_NOT_FOUND' })

    await signInAs(DEMO.superAdmin)
    expect((await rolesApi.catalog('platform')).groups[0].code).toBe('PLATFORM')
    const templates = await rolesApi.list('platform', {})
    expect(templates[0]).toMatchObject({ code: 'SUPER_ADMIN', memberCount: 1 })
    expect(templates.map((r) => r.code)).not.toContain(GYM)
  })
})

describe('creating and changing roles', () => {
  it('creates a custom role and refuses taken names, unknown and non-staff permissions', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const role = await rolesApi.create({ name: '  Clubhouse   Desk ', description: null, permissions: ['SOCIETY_VIEW', 'AMENITY_MANAGE'] })
    expect(role).toMatchObject({ name: 'Clubhouse Desk', custom: true, type: 'ADMIN', status: 'ACTIVE', permissions: ['AMENITY_MANAGE', 'SOCIETY_VIEW'] })
    expect(role.code).toMatch(/^CR_[A-Z0-9]{10}$/)
    expect(role.can).toMatchObject({ edit: true, changeStatus: true, delete: true, duplicate: true, assign: true })
    expect(db.audit[0]).toMatchObject({ action: 'ROLE_CREATED', entityType: 'ROLE', entityId: role.id, summary: 'Role Clubhouse Desk created' })

    await expect(rolesApi.create({ name: 'clubhouse desk', description: null, permissions: [] })).rejects.toMatchObject({ status: 409, code: 'ROLE_NAME_TAKEN' })
    await expect(rolesApi.create({ name: 'Treasurer', description: null, permissions: [] })).rejects.toMatchObject({ status: 409, code: 'ROLE_NAME_TAKEN' })
    await expect(rolesApi.create({ name: 'Other', description: null, permissions: ['NOPE'] })).rejects.toMatchObject({ status: 400, code: 'PERMISSION_NOT_FOUND' })
    await expect(rolesApi.create({ name: 'Other', description: null, permissions: ['PLATFORM_STATS_VIEW'] })).rejects.toMatchObject({ status: 400, code: 'PERMISSION_NOT_ALLOWED' })
    await expect(rolesApi.create({ name: 'Other', description: null, permissions: ['VISITOR_INVITE'] })).rejects.toMatchObject({ status: 400, code: 'PERMISSION_NOT_ALLOWED' })
    await expect(rolesApi.create({ name: 'X', description: null, permissions: [] })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' })
  })

  it('keeps built-in roles and templates read-only for society admins, who may copy them', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const admin = await rolesApi.get('society', 'SOCIETY_ADMIN')
    expect(admin.can).toMatchObject({ edit: false, changeStatus: false, delete: false, assign: false })
    await expect(rolesApi.update('society', 'SOCIETY_ADMIN', { name: 'Boss', description: null, permissions: [], version: admin.version }))
      .rejects.toMatchObject({ status: 403, code: 'ROLE_READ_ONLY' })

    const treasurer = await rolesApi.get('society', 'TREASURER')
    expect(treasurer).toMatchObject({ system: true, custom: false, memberCount: 1 })
    expect(treasurer.can).toMatchObject({ edit: false, delete: false, duplicate: true, assign: true })
    await expect(rolesApi.setStatus('society', 'TREASURER', 'INACTIVE')).rejects.toMatchObject({ status: 403, code: 'ROLE_READ_ONLY' })
    await expect(rolesApi.remove('TREASURER')).rejects.toMatchObject({ status: 403, code: 'ROLE_READ_ONLY' })
    expect((await rolesApi.get('society', 'RESIDENT')).can).toMatchObject({ duplicate: false, assign: false })

    const copy = await rolesApi.duplicate('TREASURER', { name: 'Treasurer (no rates)', description: null })
    expect(copy).toMatchObject({ custom: true, description: treasurer.description, permissions: treasurer.permissions })
    expect(db.audit[0]).toMatchObject({ action: 'ROLE_DUPLICATED', summary: 'Role Treasurer (no rates) created from Treasurer' })
    await expect(rolesApi.duplicate('RESIDENT', { name: 'Resident copy', description: null })).rejects.toMatchObject({ status: 400, code: 'INVALID_REQUEST' })
  })

  it('lets the super admin edit templates and refuses stale versions', async () => {
    await signInAs(DEMO.superAdmin)
    const auditor = await rolesApi.get('platform', 'AUDITOR')
    expect(auditor.can.edit).toBe(true)
    const updated = await rolesApi.update('platform', 'AUDITOR', { name: auditor.name, description: auditor.description, permissions: [...auditor.permissions, 'RESIDENT_VIEW'], version: auditor.version })
    expect(updated).toMatchObject({ version: auditor.version + 1, updatedAt: expect.any(String) })
    expect(updated.permissions).toContain('RESIDENT_VIEW')
    expect(db.audit[0]).toMatchObject({ action: 'ROLE_UPDATED', societyId: null, summary: 'Role Auditor updated (1 permission(s) added, 0 removed)' })
    await expect(rolesApi.update('platform', 'AUDITOR', { name: auditor.name, description: auditor.description, permissions: auditor.permissions, version: auditor.version }))
      .rejects.toMatchObject({ status: 409, code: 'CONCURRENT_UPDATE' })
    await expect(rolesApi.setStatus('platform', 'SUPER_ADMIN', 'INACTIVE')).rejects.toMatchObject({ status: 403, code: 'ROLE_READ_ONLY' })
  })

  it('stops an inactive role from granting anything or being given', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const neha = userBy(NEHA)
    expect((await rolesApi.userPermissions(neha.id)).permissions.map((p) => p.code)).toContain('AMENITY_MANAGE')
    const inactive = await rolesApi.setStatus('society', GYM, 'INACTIVE')
    expect(inactive.status).toBe('INACTIVE')
    expect((await rolesApi.userPermissions(neha.id)).permissions.map((p) => p.code)).not.toContain('AMENITY_MANAGE')
    await expect(rolesApi.assign(GYM, { userId: userBy(DEMO.treasurer).id })).rejects.toMatchObject({ status: 400, code: 'ROLE_NOT_ASSIGNABLE', message: 'This role is inactive. Activate it first.' })
  })

  it('deletes a custom role only when nobody holds it', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const gym = await rolesApi.get('society', GYM)
    expect(gym.can.delete).toBe(false)
    await expect(rolesApi.remove(GYM)).rejects.toMatchObject({ status: 409, code: 'ROLE_IN_USE' })
    await rolesApi.unassign(GYM, userBy(NEHA).id)
    expect((await rolesApi.get('society', GYM)).can.delete).toBe(true)
    await rolesApi.remove(GYM)
    await expect(rolesApi.get('society', GYM)).rejects.toMatchObject({ status: 404, code: 'ROLE_NOT_FOUND' })
    expect(db.audit[0]).toMatchObject({ action: 'ROLE_DELETED', entityId: gym.id })
  })
})

describe('no escalation, no self-change', () => {
  const LEAD = '9876500150'

  /** A Greenwood person whose custom role manages roles and notices, but not money or amenities. */
  async function signInAsOfficeLead() {
    await signInAs(DEMO.greenwoodAdmin)
    const role = await rolesApi.create({
      name: 'Office Lead',
      description: null,
      permissions: ['SOCIETY_VIEW', 'ROLE_VIEW', 'ROLE_ASSIGN', 'ROLE_MANAGE', 'RESIDENT_VIEW', 'NOTICE_READ', 'NOTICE_CREATE'],
    })
    await rolesApi.assign(role.code, { mobile: LEAD, countryCode: '+91', name: 'Kiran Lead', email: null })
    await signInAs(LEAD)
    return role
  }

  it('refuses to grant, copy, give or take away permissions the caller does not hold', async () => {
    const lead = await signInAsOfficeLead()
    await expect(rolesApi.create({ name: 'Money', description: null, permissions: ['BILL_WAIVE'] })).rejects.toMatchObject({ status: 403, code: 'ROLE_ESCALATION' })
    await expect(rolesApi.duplicate('TREASURER', { name: 'Treasurer copy', description: null })).rejects.toMatchObject({ status: 403, code: 'ROLE_ESCALATION' })
    expect((await rolesApi.get('society', 'TREASURER')).can).toMatchObject({ duplicate: false, assign: false })

    const neha = userBy(NEHA)
    await expect(rolesApi.assign('TREASURER', { userId: neha.id })).rejects.toMatchObject({ status: 403, code: 'ROLE_ESCALATION' })
    await expect(rolesApi.unassign('TREASURER', userBy(DEMO.treasurer).id)).rejects.toMatchObject({ status: 403, code: 'ROLE_ESCALATION' })
    await expect(rolesApi.setUserRoles(neha.id, [])).rejects.toMatchObject({ status: 403, code: 'ROLE_ESCALATION' })

    const roles = await rolesApi.userRoles(neha.id)
    expect(roles.assignable?.map((r) => r.code)).toEqual([lead.code])
    expect(roles.roles.map((r) => [r.code, r.removable])).toEqual([['RESIDENT', false], [GYM, false]])
    // Only the Office Lead role was given, and nothing changed for Neha.
    expect(db.memberships.filter((m) => m.userId === neha.id && m.status === 'ACTIVE').map((m) => m.role).sort()).toEqual([GYM, 'RESIDENT'].sort())
  })

  it('refuses changes to your own roles and to a role you hold', async () => {
    const lead = await signInAsOfficeLead()
    const me = userBy(LEAD)
    await expect(rolesApi.setUserRoles(me.id, [])).rejects.toMatchObject({ status: 403, code: 'ROLE_SELF_CHANGE' })
    await expect(rolesApi.unassign(lead.code, me.id)).rejects.toMatchObject({ status: 403, code: 'ROLE_SELF_CHANGE' })
    const current = await rolesApi.get('society', lead.code)
    expect(current.can).toMatchObject({ edit: false, changeStatus: false, delete: false })
    await expect(rolesApi.update('society', lead.code, { name: 'Office Lead', description: null, permissions: current.permissions, version: current.version }))
      .rejects.toMatchObject({ status: 403, code: 'ROLE_SELF_CHANGE' })
    const own = await rolesApi.userRoles(me.id)
    expect(own.assignable).toEqual([])
    expect(own.roles.every((r) => !r.removable)).toBe(true)
  })
})

describe('giving and taking roles', () => {
  it('gives a role by mobile number, lists the person and takes it away again', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const member = await rolesApi.assign('ACCOUNTANT', { mobile: '9876500151', countryCode: '+91', name: 'Ritu Desai', email: 'ritu@example.com' })
    expect(member).toMatchObject({ name: 'Ritu Desai', mobile: '9876500151', status: 'ACTIVE', assignedBy: userBy(DEMO.greenwoodAdmin).id })
    expect((await rolesApi.members('ACCOUNTANT', {})).content.map((m) => m.userId)).toEqual([member.userId])
    const staff = await rolesApi.staff({ role: 'ACCOUNTANT' })
    expect(staff.content.map((s) => [s.name, s.roles.map((r) => r.code)])).toEqual([['Ritu Desai', ['ACCOUNTANT']]])
    expect(db.audit[0]).toMatchObject({ action: 'ROLE_ASSIGNED', entityType: 'USER', entityId: member.userId, summary: 'Accountant given to User ******0151' })

    await rolesApi.unassign('ACCOUNTANT', member.userId)
    expect((await rolesApi.members('ACCOUNTANT', {})).totalElements).toBe(0)
    expect(db.audit[0]).toMatchObject({ action: 'ROLE_REMOVED' })
    await expect(rolesApi.unassign('ACCOUNTANT', member.userId)).rejects.toMatchObject({ status: 404, code: 'USER_NOT_FOUND' })
  })

  it('sets a person’s staff roles in one go and leaves their resident membership alone', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const neha = userBy(NEHA)
    const result = await rolesApi.setUserRoles(neha.id, ['HELPDESK_MANAGER'])
    expect(result.roles.map((r) => r.code)).toEqual(['HELPDESK_MANAGER', 'RESIDENT'])
    expect(result.assignable?.map((r) => r.code)).toContain(GYM)
    expect(result.assignable?.map((r) => r.code)).not.toContain('SOCIETY_ADMIN')
    expect((await rolesApi.staff({})).content.find((s) => s.userId === neha.id)?.roles.map((r) => r.code)).toEqual(['HELPDESK_MANAGER'])
  })

  it('only gives staff roles, Society Admins only through the platform, and only to people of the society', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const neha = userBy(NEHA)
    await expect(rolesApi.assign('RESIDENT', { userId: neha.id })).rejects.toMatchObject({ status: 400, code: 'ROLE_NOT_ASSIGNABLE' })
    await expect(rolesApi.assign('SOCIETY_ADMIN', { userId: neha.id })).rejects.toMatchObject({ status: 400, code: 'ROLE_NOT_ASSIGNABLE', message: 'Society Admins are appointed by the platform team.' })
    await expect(rolesApi.assign('TREASURER', { userId: userBy(DEMO.lakeviewAdmin).id })).rejects.toMatchObject({ status: 404, code: 'USER_NOT_FOUND' })
    await expect(rolesApi.assign('TREASURER', {})).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: { mobile: 'Choose a person or enter their mobile number.' } })
  })

  it('keeps the last Society Admin of a society, whichever screen removes them', async () => {
    await signInAs(DEMO.superAdmin)
    const riverside = society('RIVERSIDE')
    const only = db.memberships.find((m) => m.societyId === riverside.id && m.role === 'SOCIETY_ADMIN' && m.status === 'ACTIVE')!
    useSocietyStore.setState({ societyId: riverside.id })
    await expect(rolesApi.unassign('SOCIETY_ADMIN', only.userId)).rejects.toMatchObject({ status: 409, code: 'LAST_SOCIETY_ADMIN' })
    await expect(rolesApi.setUserRoles(only.userId, [])).rejects.toMatchObject({ status: 409, code: 'LAST_SOCIETY_ADMIN' })
    await expect(societiesApi.removeAdmin(riverside.id, only.userId)).rejects.toMatchObject({ status: 409, code: 'LAST_SOCIETY_ADMIN' })
    expect(only.status).toBe('ACTIVE')

    // With two admins one may go.
    const lakeview = society('LAKEVIEW')
    useSocietyStore.setState({ societyId: lakeview.id })
    await rolesApi.unassign('SOCIETY_ADMIN', userBy(DEMO.multiAdmin).id)
    await expect(rolesApi.unassign('SOCIETY_ADMIN', userBy(DEMO.lakeviewAdmin).id)).rejects.toMatchObject({ status: 409, code: 'LAST_SOCIETY_ADMIN' })
  })
})

describe('one permission per operation (V15)', () => {
  /** Signs in as a new Greenwood staff member whose custom role holds exactly `permissions`. */
  async function signInWithRole(mobile: string, permissions: string[]) {
    await signInAs(DEMO.greenwoodAdmin)
    const role = await rolesApi.create({ name: `Desk ${mobile.slice(-3)}`, description: null, permissions })
    await rolesApi.assign(role.code, { mobile, countryCode: '+91', name: `Staff ${mobile.slice(-3)}`, email: null })
    await signInAs(mobile)
    return userBy(mobile)
  }

  it('assigns complaints only to staff who work on them, and keeps assigning apart from working', async () => {
    const agent = await signInWithRole('9876500161', ['COMPLAINT_VIEW', 'COMPLAINT_EDIT'])
    const dispatcher = await signInWithRole('9876500162', ['COMPLAINT_VIEW', 'COMPLAINT_ASSIGN'])
    const complaint = db.complaints.find((c) => c.societyId === society('GREENWOOD').id && c.status === 'OPEN')!

    const assignees = (await complaintsApi.assignees()).map((a) => a.id)
    expect(assignees).toContain(agent.id)
    expect(assignees).not.toContain(dispatcher.id)
    await expect(complaintsApi.update(complaint.id, { assignedToUserId: dispatcher.id })).rejects.toMatchObject({ status: 400, code: 'INVALID_ASSIGNEE' })
    expect((await complaintsApi.update(complaint.id, { assignedToUserId: agent.id })).assignedTo?.id).toBe(agent.id)
    await expect(complaintsApi.update(complaint.id, { adminRemarks: 'Urgent' })).rejects.toMatchObject({ status: 403 })
    await expect(complaintsApi.changeStatus(complaint.id, { status: 'IN_PROGRESS' })).rejects.toMatchObject({ status: 403 })

    await signInAs('9876500161')
    await expect(complaintsApi.assignees()).rejects.toMatchObject({ status: 403 })
    expect((await complaintsApi.changeStatus(complaint.id, { status: 'IN_PROGRESS' })).status).toBe('IN_PROGRESS')
  })

  it('lets a writer draft a notice and attach files to it, but not publish or delete it', async () => {
    await signInWithRole('9876500163', ['NOTICE_READ', 'NOTICE_CREATE'])
    const request = { title: 'Water tank cleaning', body: 'No water on Sunday from 10 to 2.', category: 'MAINTENANCE' as const, audience: 'ALL' as const }
    await expect(noticesApi.create({ ...request, publish: true })).rejects.toMatchObject({ status: 403 })
    const draft = await noticesApi.create(request)
    expect(draft.status).toBe('DRAFT')

    const createObjectURL = URL.createObjectURL
    URL.createObjectURL = () => 'blob:circular'
    try {
      const pdf = new File(['%PDF-1.4'], 'circular.pdf', { type: 'application/pdf' })
      expect((await noticesApi.attach(draft.id, pdf)).attachments).toHaveLength(1)
      // Someone else's draft needs NOTICE_EDIT.
      await signInAs(DEMO.greenwoodAdmin)
      const adminDraft = await noticesApi.create({ ...request, title: 'Lift maintenance' })
      await signInAs('9876500163')
      await expect(noticesApi.attach(adminDraft.id, pdf)).rejects.toMatchObject({ status: 403 })
    } finally {
      URL.createObjectURL = createObjectURL
    }
    await expect(noticesApi.publish(draft.id)).rejects.toMatchObject({ status: 403 })
    await expect(noticesApi.remove(draft.id)).rejects.toMatchObject({ status: 403 })
  })

  it('keeps a vehicle registered by staff who may not approve vehicles pending', async () => {
    await signInWithRole('9876500164', ['VEHICLE_VIEW', 'VEHICLE_CREATE'])
    const van = await vehiclesApi.create({ registrationNumber: 'MH12SO4321', vehicleType: 'CAR', category: 'SERVICE', ownerName: 'Lift maintenance' })
    expect(van.registration.status).toBe('PENDING')
    await expect(vehiclesApi.approve(van.id)).rejects.toMatchObject({ status: 403 })

    await signInAs(DEMO.greenwoodAdmin)
    expect((await vehiclesApi.approve(van.id)).registration.status).toBe('APPROVED')
    const car = await vehiclesApi.create({ registrationNumber: 'MH12SO5678', vehicleType: 'CAR', category: 'SERVICE', ownerName: 'Security van' })
    expect(car.registration.status).toBe('APPROVED')
  })
})

describe('who can do what', () => {
  it('explains where each permission comes from', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const perms = await rolesApi.userPermissions(userBy(NEHA).id)
    expect(perms.permissions.find((p) => p.code === 'AMENITY_MANAGE')).toEqual({ code: 'AMENITY_MANAGE', module: 'AMENITIES', action: 'MANAGE', grantedBy: ['Gym Committee'] })
    expect(perms.permissions.find((p) => p.code === 'NOTICE_READ')?.grantedBy).toEqual(['Resident (Owner / Tenant)', 'Gym Committee'])
    expect(perms.permissions.some((p) => p.code === 'BILL_WAIVE')).toBe(false)
  })

  it('filters the audit log to one role', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const gym = await rolesApi.get('society', GYM)
    const page = await reportsApi.audit({ entityType: 'ROLE', entityId: gym.id })
    expect(page.content.map((a) => a.action)).toEqual(['ROLE_CREATED'])
  })
})
