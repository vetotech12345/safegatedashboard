import { describe, expect, it } from 'vitest'
import { navAllowed, parkingNav, societyNav } from '@/components/layout/navigation'
import type { CurrentUser } from '@/features/auth/types'
import { toCsv } from './csv'
import { formatDuration, formatMobile, humanize, maskMobile } from './format'
import { adminMemberships, canUseDashboard, isSuperAdmin, permissionsFor, roleLabel, type Permission } from './permissions'

describe('format', () => {
  it('masks mobile numbers for lists', () => {
    expect(maskMobile('9876543210')).toBe('98•••••210')
    expect(maskMobile(null)).toBe('—')
  })
  it('formats full numbers for detail pages', () => {
    expect(formatMobile('9876543210')).toBe('+91 98765 43210')
  })
  it('humanizes enum values', () => {
    expect(humanize('IN_PROGRESS')).toBe('In progress')
  })
  it('formats durations', () => {
    expect(formatDuration('2026-11-04T10:00:00Z', '2026-11-04T11:20:00Z')).toBe('1 h 20 min')
    expect(formatDuration('2026-11-04T10:00:00Z', '2026-11-04T10:09:00Z')).toBe('9 min')
  })
})

describe('csv', () => {
  it('quotes cells and neutralises spreadsheet formulas', () => {
    const csv = toCsv([{ name: '=HYPERLINK("x")', note: 'a, "b"' }], [
      { header: 'Name', value: (r) => r.name },
      { header: 'Note', value: (r) => r.note },
    ])
    expect(csv).toBe('Name,Note\r\n"\'=HYPERLINK(""x"")","a, ""b"""')
  })
})

function user(partial: Partial<CurrentUser>): CurrentUser {
  return {
    id: 'u1', name: 'Test', mobile: '9876500100', countryCode: '+91', email: null, role: null, roles: [], status: 'ACTIVE',
    profileComplete: true, avatarUrl: null, activeSocietyId: null, resident: null, guard: null, memberships: [], ...partial,
  }
}

describe('permissions (UI hints mirroring migration V8)', () => {
  const societyAdmin = user({ roles: ['SOCIETY_ADMIN'], memberships: [{ societyId: 's1', societyName: 'A', role: 'SOCIETY_ADMIN', status: 'ACTIVE' }] })
  const resident = user({ role: 'RESIDENT', roles: ['RESIDENT'], memberships: [{ societyId: 's1', societyName: 'A', role: 'RESIDENT', status: 'ACTIVE' }] })
  const superAdmin = user({ roles: ['SUPER_ADMIN'] })

  it('lets only admins use the dashboard', () => {
    expect(canUseDashboard(societyAdmin)).toBe(true)
    expect(canUseDashboard(superAdmin)).toBe(true)
    expect(canUseDashboard(resident)).toBe(false)
    expect(canUseDashboard(user({ roles: ['SUPER_ADMIN'], status: 'INACTIVE' }))).toBe(false)
  })

  it('uses roles/memberships, not the precedence-based `role` field', () => {
    // A resident who is also an admin gets role RESIDENT from /users/me but must still get in.
    const both = user({ role: 'RESIDENT', roles: ['RESIDENT', 'SOCIETY_ADMIN'], memberships: [
      { societyId: 's1', societyName: 'A', role: 'RESIDENT', status: 'ACTIVE' },
      { societyId: 's1', societyName: 'A', role: 'SOCIETY_ADMIN', status: 'ACTIVE' },
    ] })
    expect(canUseDashboard(both)).toBe(true)
    expect(adminMemberships(both)).toHaveLength(1)
  })

  it('grants society permissions only in the admin’s own society', () => {
    expect(permissionsFor(societyAdmin, 's1').has('RESIDENT_APPROVE')).toBe(true)
    expect(permissionsFor(societyAdmin, 's1').has('REPORT_EXPORT')).toBe(true)
    expect(permissionsFor(societyAdmin, 's2').size).toBe(0)
    expect(permissionsFor(societyAdmin, 's1').has('PLATFORM_SOCIETY_CREATE')).toBe(false)
  })

  it('gives super admins platform permissions everywhere', () => {
    expect(isSuperAdmin(superAdmin)).toBe(true)
    expect(permissionsFor(superAdmin, null).has('PLATFORM_SOCIETY_CREATE')).toBe(true)
    expect(permissionsFor(superAdmin, 'any').has('COMPLAINT_ASSIGN')).toBe(true)
  })
})

describe('permissions from /users/me (configurable roles, backend V13+)', () => {
  const treasurer = user({
    role: 'TREASURER',
    roles: ['TREASURER'],
    memberships: [{ societyId: 's1', societyName: 'A', role: 'TREASURER', roleName: 'Treasurer', roleType: 'ADMIN', status: 'ACTIVE' }],
    platformPermissions: [],
    societyPermissions: { s1: ['SOCIETY_VIEW', 'BILL_WAIVE', 'REPORT_VIEW'] },
  })
  const residentAndStaff = user({
    role: 'RESIDENT',
    roles: ['RESIDENT', 'CR_GYMK7Q2WPA'],
    memberships: [
      { societyId: 's1', societyName: 'A', role: 'RESIDENT', roleName: 'Resident (Owner / Tenant)', roleType: 'RESIDENT', status: 'ACTIVE' },
      { societyId: 's2', societyName: 'B', role: 'CR_GYMK7Q2WPA', roleName: 'Gym Committee', roleType: 'ADMIN', status: 'ACTIVE' },
    ],
    platformPermissions: [],
    societyPermissions: { s1: ['PARKING_VIEW', 'NOTICE_READ'], s2: ['AMENITY_MANAGE', 'NOTICE_CREATE'] },
  })
  const superAdmin = user({ roles: ['SUPER_ADMIN'], platformPermissions: ['PLATFORM_STATS_VIEW', 'SOCIETY_VIEW', 'ROLE_MANAGE'], societyPermissions: {} })

  it('lets any staff role use the dashboard, and counts staff societies only', () => {
    expect(canUseDashboard(treasurer)).toBe(true)
    expect(canUseDashboard(residentAndStaff)).toBe(true)
    expect(adminMemberships(residentAndStaff).map((m) => m.societyId)).toEqual(['s2'])
  })

  it('takes the permissions the backend computed, per society', () => {
    expect([...permissionsFor(treasurer, 's1')].sort()).toEqual(['BILL_WAIVE', 'REPORT_VIEW', 'SOCIETY_VIEW'])
    expect(permissionsFor(treasurer, 's1').has('COMPLAINT_VIEW')).toBe(false)
    expect(permissionsFor(treasurer, 's2').size).toBe(0)
    expect(permissionsFor(treasurer, null).size).toBe(0)
  })

  it('ignores a society where the person is only a resident', () => {
    expect(permissionsFor(residentAndStaff, 's1').size).toBe(0)
    expect(permissionsFor(residentAndStaff, 's2').has('AMENITY_MANAGE')).toBe(true)
  })

  it('applies platform permissions alone without a society, and all of them inside one', () => {
    expect([...permissionsFor(superAdmin, null)]).toEqual(['PLATFORM_STATS_VIEW'])
    expect(permissionsFor(superAdmin, 's9').has('ROLE_MANAGE')).toBe(true)
  })

  it('names the staff roles a person holds', () => {
    expect(roleLabel(treasurer, 's1')).toBe('Treasurer')
    expect(roleLabel(residentAndStaff, 's2')).toBe('Gym Committee')
    expect(roleLabel(residentAndStaff, 's1')).toBe('Gym Committee')
    expect(roleLabel(superAdmin)).toBe('Super admin')
  })
})

describe('navigation by permission (V15)', () => {
  const holding = (...codes: Permission[]) => (p: Permission) => codes.includes(p)
  const item = (to: string) => [...societyNav.items, ...parkingNav.items].find((i) => i.to === to)!

  it('needs the page permission and one of the alternatives', () => {
    const payments = item('/society/parking/payments')
    expect(navAllowed(payments, holding('PARKING_LOG_VIEW', 'PARKING_PAYMENT_RECORD'))).toBe(true)
    expect(navAllowed(payments, holding('PARKING_LOG_VIEW', 'PARKING_PAYMENT_MANAGE'))).toBe(true)
    expect(navAllowed(payments, holding('PARKING_PAYMENT_RECORD'))).toBe(false)
    expect(navAllowed(payments, holding('PARKING_LOG_VIEW'))).toBe(false)
  })

  it('shows notices to staff who work on them, not to readers', () => {
    expect(navAllowed(item('/society/notices'), holding('NOTICE_PUBLISH'))).toBe(true)
    expect(navAllowed(item('/society/notices'), holding('NOTICE_READ'))).toBe(false)
    expect(navAllowed(item('/society/complaints'), holding('COMPLAINT_VIEW'))).toBe(true)
    expect(navAllowed(item('/society/complaints'), holding('COMPLAINT_ASSIGN'))).toBe(false)
  })
})
