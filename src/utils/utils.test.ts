import { describe, expect, it } from 'vitest'
import type { CurrentUser } from '@/features/auth/types'
import { toCsv } from './csv'
import { formatDuration, formatMobile, humanize, maskMobile } from './format'
import { adminMemberships, canUseDashboard, isSuperAdmin, permissionsFor } from './permissions'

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
    expect(permissionsFor(societyAdmin, 's1').has('RESIDENT_MANAGE')).toBe(true)
    expect(permissionsFor(societyAdmin, 's2').size).toBe(0)
    expect(permissionsFor(societyAdmin, 's1').has('PLATFORM_SOCIETY_CREATE')).toBe(false)
  })

  it('gives super admins platform permissions everywhere', () => {
    expect(isSuperAdmin(superAdmin)).toBe(true)
    expect(permissionsFor(superAdmin, null).has('PLATFORM_SOCIETY_CREATE')).toBe(true)
    expect(permissionsFor(superAdmin, 'any').has('COMPLAINT_MANAGE')).toBe(true)
  })
})
