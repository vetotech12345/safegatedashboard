// DEVELOPMENT ONLY. Mock of society/controller/{Society,Platform,Lookup}Controller.java.

import type { Society, SocietySettings } from '@/features/societies/types'
import { activeMemberships, audit, authenticate, currentSocietyId, ensureAnotherAdmin, hasPermission, isSocietyAdmin, requireSuperAdmin } from '../context'
import { applySort, bodyOf, fail, matchesQuery, paginate, pageParams, route, type MockRequest } from '../http'
import type { MockDb } from '../db'
import { newId } from '../prng'
import { normalizeMobile, trimToNull, Validator } from '../validate'

const SORT_FIELDS = ['name', 'code', 'city', 'createdAt', 'status']
const PIN_RE = /^[A-Za-z0-9 -]{3,10}$/

/**
 * A society the caller works in with a staff role (super admin: any) and holds `permission` in
 * (SocietyService: SOCIETY_VIEW to read, SOCIETY_UPDATE to change). Other societies are reported as not found.
 */
function societyFor(db: MockDb, req: MockRequest, permission = 'SOCIETY_VIEW') {
  const user = authenticate(db, req)
  const society = db.societies.find((s) => s.id === req.params.id)
  if (!society || !isSocietyAdmin(db, user, society.id)) throw fail.notFound('SOCIETY_NOT_FOUND', 'This society does not exist.')
  if (!hasPermission(db, user, society.id, permission)) throw fail.forbidden()
  if (!user.superAdmin && society.status !== 'ACTIVE') throw fail.forbidden('SOCIETY_INACTIVE', 'This society is not active.')
  return { user, society }
}

function validateDetails(body: Partial<Society>, v = new Validator()) {
  return v
    .required(body.name, 'name', 'Name is required')
    .maxLength(body.name, 120, 'name')
    .required(body.addressLine1, 'addressLine1', 'Address is required')
    .maxLength(body.addressLine1, 200, 'addressLine1')
    .maxLength(body.addressLine2, 200, 'addressLine2')
    .required(body.city, 'city', 'City is required')
    .maxLength(body.city, 80, 'city')
    .required(body.state, 'state', 'State is required')
    .maxLength(body.state, 80, 'state')
    .required(body.pinCode, 'pinCode', 'PIN code is required')
    .check(!body.pinCode || PIN_RE.test(body.pinCode), 'pinCode', 'Enter a valid PIN code')
    .maxLength(body.country, 60, 'country')
    .maxLength(body.contactPhone, 20, 'contactPhone')
    .email(body.contactEmail, 'contactEmail')
    .maxLength(body.timeZone, 40, 'timeZone')
}

function applyDetails(target: Society, body: Partial<Society>) {
  target.name = String(body.name).trim()
  target.addressLine1 = String(body.addressLine1).trim()
  target.addressLine2 = trimToNull(body.addressLine2)
  target.city = String(body.city).trim()
  target.state = String(body.state).trim()
  target.pinCode = String(body.pinCode).trim()
  target.country = trimToNull(body.country) ?? 'India'
  target.contactPhone = trimToNull(body.contactPhone)
  target.contactEmail = trimToNull(body.contactEmail)
  target.timeZone = trimToNull(body.timeZone) ?? 'Asia/Kolkata'
}

route('GET', '/societies', ({ req, db }) => {
  const user = authenticate(db, req)
  const adminOf = new Set(activeMemberships(db, user.id).filter((m) => m.role === 'SOCIETY_ADMIN').map((m) => m.societyId))
  if (!user.superAdmin && adminOf.size === 0) throw fail.forbidden()
  const { page, size } = pageParams(req)
  const rows = db.societies
    .filter((s) => user.superAdmin || adminOf.has(s.id))
    .filter((s) => !req.query.status || s.status === req.query.status)
    .filter((s) => matchesQuery(req.query.q, s.name, s.code, s.city))
  return paginate(applySort(rows, req.query.sort, SORT_FIELDS, (a, b) => a.name.localeCompare(b.name)), page, size)
})

route('POST', '/societies', ({ req, db }) => {
  const user = requireSuperAdmin(db, req)
  const body = bodyOf<Society>(req)
  const v = new Validator()
    .required(body.code, 'code', 'Society code is required')
    .check(!body.code || /^[A-Za-z0-9-]{3,20}$/.test(body.code), 'code', 'Code must be 3-20 letters, digits or hyphens')
  validateDetails(body, v).done()
  const code = String(body.code).trim().toUpperCase()
  if (db.societies.some((s) => s.code === code)) throw fail.field('SOCIETY_CODE_TAKEN', 'code', 'This society code is already in use.', 409)
  const now = new Date().toISOString()
  const society: Society = {
    id: newId(),
    code,
    name: '',
    addressLine1: '',
    addressLine2: null,
    city: '',
    state: '',
    pinCode: '',
    country: 'India',
    contactPhone: null,
    contactEmail: null,
    timeZone: 'Asia/Kolkata',
    status: 'ACTIVE',
    subscriptionPlan: body.subscriptionPlan ?? 'TRIAL',
    subscriptionValidUntil: body.subscriptionValidUntil ?? null,
    createdAt: now,
    updatedAt: now,
  }
  applyDetails(society, body)
  db.societies.push(society)
  const maxInvite = Number(db.platformSettings.find((p) => p.key === 'society.default.max-invite-hours')?.value ?? 168)
  db.settings.push({
    societyId: society.id,
    maxInviteValidityHours: maxInvite,
    approvalTimeoutSeconds: 180,
    pendingVisitorExpiryMinutes: 30,
    visitorRetentionDays: 365,
    visitPurposes: ['Personal visit', 'Family visit', 'Repair / service', 'Cab pickup', 'Meeting', 'Delivery'],
    deliveryCompanies: [],
    deliveryApprovalRules: { FOOD: true, GROCERY: true, COURIER: false, ECOMMERCE: false, OTHER: true },
  })
  audit(db, society.id, user, 'SOCIETY_CREATED', 'SOCIETY', society.id, `Society ${society.name} (${society.code}) created`)
  return { status: 201, data: society }
})

route('GET', '/societies/:id', ({ req, db }) => societyFor(db, req).society)

route('PUT', '/societies/:id', ({ req, db }) => {
  const { user, society } = societyFor(db, req, 'SOCIETY_UPDATE')
  const body = bodyOf<Society>(req)
  validateDetails(body).done()
  applyDetails(society, body)
  society.updatedAt = new Date().toISOString()
  audit(db, society.id, user, 'SOCIETY_UPDATED', 'SOCIETY', society.id, `Society ${society.name} updated`)
  return society
})

route('PATCH', '/societies/:id/status', ({ req, db }) => {
  const user = requireSuperAdmin(db, req)
  const society = db.societies.find((s) => s.id === req.params.id)
  if (!society) throw fail.notFound('SOCIETY_NOT_FOUND', 'This society does not exist.')
  const body = bodyOf<{ status: Society['status']; subscriptionPlan: Society['subscriptionPlan']; subscriptionValidUntil: string; reason: string }>(req)
  if (body.status !== 'ACTIVE' && body.status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  const changed = society.status !== body.status
  society.status = body.status
  if (body.subscriptionPlan) society.subscriptionPlan = body.subscriptionPlan
  if (body.subscriptionValidUntil !== undefined) society.subscriptionValidUntil = body.subscriptionValidUntil || null
  society.updatedAt = new Date().toISOString()
  audit(db, society.id, user, 'SOCIETY_STATUS_CHANGED', 'SOCIETY', society.id,
    changed ? `Society ${society.name} ${body.status === 'ACTIVE' ? 'activated' : 'deactivated'}${body.reason ? `: ${body.reason}` : ''}` : `Subscription of ${society.name} updated`)
  return society
})

route('GET', '/societies/:id/settings', ({ req, db }) => {
  const { society } = societyFor(db, req)
  const { societyId: _s, ...settings } = db.settings.find((s) => s.societyId === society.id)!
  return settings
})

route('PUT', '/societies/:id/settings', ({ req, db }) => {
  const { user, society } = societyFor(db, req, 'SOCIETY_UPDATE')
  const body = bodyOf<SocietySettings>(req)
  const inRange = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
  new Validator()
    .check(inRange(body.maxInviteValidityHours, 1, 720), 'maxInviteValidityHours', 'must be between 1 and 720')
    .check(inRange(body.approvalTimeoutSeconds, 30, 3600), 'approvalTimeoutSeconds', 'must be between 30 and 3600')
    .check(inRange(body.pendingVisitorExpiryMinutes, 5, 1440), 'pendingVisitorExpiryMinutes', 'must be between 5 and 1440')
    .check(inRange(body.visitorRetentionDays, 30, 3650), 'visitorRetentionDays', 'must be between 30 and 3650')
    .check(!body.visitPurposes || body.visitPurposes.length <= 30, 'visitPurposes', 'size must be between 0 and 30')
    .check(!body.deliveryCompanies || body.deliveryCompanies.length <= 50, 'deliveryCompanies', 'size must be between 0 and 50')
    .done()
  const row = db.settings.find((s) => s.societyId === society.id)!
  Object.assign(row, {
    maxInviteValidityHours: body.maxInviteValidityHours,
    approvalTimeoutSeconds: body.approvalTimeoutSeconds,
    pendingVisitorExpiryMinutes: body.pendingVisitorExpiryMinutes,
    visitorRetentionDays: body.visitorRetentionDays,
    visitPurposes: (body.visitPurposes ?? []).map((p) => p.trim()).filter(Boolean),
    deliveryCompanies: (body.deliveryCompanies ?? []).map((p) => p.trim()).filter(Boolean),
    deliveryApprovalRules: { ...row.deliveryApprovalRules, ...(body.deliveryApprovalRules ?? {}) },
  })
  audit(db, society.id, user, 'SOCIETY_SETTINGS_UPDATED', 'SOCIETY', society.id, 'Visitor and delivery rules updated')
  const { societyId: _s, ...settings } = row
  return settings
})

function memberResponse(db: MockDb, m: MockDb['memberships'][number]) {
  const u = db.users.find((x) => x.id === m.userId)!
  return { userId: u.id, name: u.name ?? '', mobile: u.mobile, email: u.email, role: m.role, status: u.status === 'ACTIVE' ? m.status : 'INACTIVE', since: m.createdAt }
}

route('GET', '/societies/:id/admins', ({ req, db }) => {
  const { society } = societyFor(db, req)
  return db.memberships
    .filter((m) => m.societyId === society.id && m.role === 'SOCIETY_ADMIN' && m.status === 'ACTIVE')
    .map((m) => memberResponse(db, m))
})

route('POST', '/societies/:id/admins', ({ req, db }) => {
  const actor = requireSuperAdmin(db, req)
  const society = db.societies.find((s) => s.id === req.params.id)
  if (!society) throw fail.notFound('SOCIETY_NOT_FOUND', 'This society does not exist.')
  const body = bodyOf<{ name: string; mobile: string; email: string }>(req)
  new Validator().name(body.name).required(body.mobile, 'mobile', 'Mobile number is required').email(body.email).done()
  const mobile = normalizeMobile(body.mobile)
  let user = db.users.find((u) => u.mobile === mobile)
  if (!user) {
    user = { id: newId(), name: String(body.name).trim(), mobile, countryCode: '+91', email: trimToNull(body.email), status: 'ACTIVE', superAdmin: false, profileComplete: true, createdAt: new Date().toISOString() }
    db.users.push(user)
  }
  const existing = db.memberships.find((m) => m.userId === user!.id && m.societyId === society.id && m.role === 'SOCIETY_ADMIN')
  if (existing?.status === 'ACTIVE') throw fail.conflict('DATA_CONFLICT', 'This person is already an administrator of the society.')
  if (existing) existing.status = 'ACTIVE'
  const membership = existing ?? { id: newId(), userId: user.id, societyId: society.id, role: 'SOCIETY_ADMIN' as const, status: 'ACTIVE' as const, createdAt: new Date().toISOString() }
  if (!existing) db.memberships.push(membership)
  audit(db, society.id, actor, 'SOCIETY_ADMIN_ADDED', 'USER', user.id, `${user.name} made administrator of ${society.name}`)
  return { status: 201, data: memberResponse(db, membership) }
})

route('DELETE', '/societies/:id/admins/:userId', ({ req, db }) => {
  const actor = requireSuperAdmin(db, req)
  const society = db.societies.find((s) => s.id === req.params.id)
  if (!society) throw fail.notFound('SOCIETY_NOT_FOUND', 'This society does not exist.')
  const membership = db.memberships.find((m) => m.userId === req.params.userId && m.societyId === society.id && m.role === 'SOCIETY_ADMIN' && m.status === 'ACTIVE')
  if (!membership) throw fail.notFound('USER_NOT_FOUND', 'This user does not exist.')
  ensureAnotherAdmin(db, society.id, membership.userId)
  membership.status = 'INACTIVE'
  const u = db.users.find((x) => x.id === membership.userId)
  audit(db, society.id, actor, 'SOCIETY_ADMIN_REMOVED', 'USER', membership.userId, `${u?.name ?? 'Administrator'} removed from ${society.name}`)
  return { status: 204 }
})

route('GET', '/platform/stats', ({ req, db }) => {
  requireSuperAdmin(db, req)
  const active = db.societies.filter((s) => s.status === 'ACTIVE').length
  const count = (role: string) => db.memberships.filter((m) => m.role === role && m.status === 'ACTIVE').length
  return {
    totalSocieties: db.societies.length,
    activeSocieties: active,
    inactiveSocieties: db.societies.length - active,
    activeResidents: count('RESIDENT'),
    activeGuards: count('GUARD'),
    activeSocietyAdmins: count('SOCIETY_ADMIN'),
    totalUsers: db.users.length,
  }
})

route('GET', '/platform/settings', ({ req, db }) => {
  requireSuperAdmin(db, req)
  return [...db.platformSettings].sort((a, b) => a.key.localeCompare(b.key))
})

route('PUT', '/platform/settings', ({ req, db }) => {
  const user = requireSuperAdmin(db, req)
  const values = bodyOf<Record<string, string>>(req)
  for (const [key, value] of Object.entries(values)) {
    if (!/^[a-z0-9.-]{3,80}$/.test(key) || typeof value !== 'string' || value.length > 1000) {
      throw fail.field('VALIDATION_FAILED', key, 'Keys use lowercase letters, digits, dots and hyphens; values are at most 1000 characters')
    }
  }
  const now = new Date().toISOString()
  for (const [key, value] of Object.entries(values)) {
    const row = db.platformSettings.find((p) => p.key === key)
    if (row) Object.assign(row, { value, updatedAt: now })
    else db.platformSettings.push({ key, value: value as string, description: null, updatedAt: now })
  }
  audit(db, null, user, 'PLATFORM_SETTINGS_UPDATED', 'PLATFORM', null, 'Platform settings updated')
  return [...db.platformSettings].sort((a, b) => a.key.localeCompare(b.key))
})

route('GET', '/config/lookups', ({ req, db }) => {
  const user = authenticate(db, req)
  let rules: SocietySettings | undefined
  try {
    rules = db.settings.find((s) => s.societyId === currentSocietyId(db, user, req))
  } catch {
    rules = undefined
  }
  const approval = rules?.deliveryApprovalRules ?? { FOOD: true, GROCERY: true, COURIER: false, ECOMMERCE: false, OTHER: true }
  return {
    visitorTypes: [['GUEST', 'Guest'], ['FAMILY', 'Family / Friend'], ['SERVICE', 'Service provider'], ['DELIVERY', 'Delivery agent'], ['CAB', 'Cab'], ['OTHER', 'Other']].map(([code, label]) => ({ code, label })),
    deliveryCategories: (['FOOD', 'GROCERY', 'COURIER', 'ECOMMERCE', 'OTHER'] as const).map((code) => ({
      code,
      label: { FOOD: 'Food', GROCERY: 'Grocery', COURIER: 'Courier', ECOMMERCE: 'E-commerce', OTHER: 'Other' }[code],
      requiresApproval: approval[code] ?? true,
    })),
    staffCategories: [['MAID', 'Maid'], ['DRIVER', 'Driver'], ['COOK', 'Cook'], ['CLEANER', 'Cleaner'], ['OTHER', 'Other']].map(([code, label]) => ({ code, label })),
    complaintCategories: [['PLUMBING', 'Plumbing'], ['ELECTRICAL', 'Electrical'], ['LIFT', 'Lift'], ['SECURITY', 'Security'], ['HOUSEKEEPING', 'Housekeeping'], ['PARKING', 'Parking'], ['AMENITIES', 'Amenities'], ['OTHER', 'Other']].map(([code, label]) => ({ code, label })),
    noticeCategories: [['GENERAL', 'General'], ['MAINTENANCE', 'Maintenance'], ['EVENT', 'Events'], ['FINANCE', 'Finance'], ['SAFETY', 'Safety']].map(([code, label]) => ({ code, label })),
    visitPurposes: rules?.visitPurposes.length ? rules.visitPurposes : ['Personal visit', 'Delivery'],
    deliveryCompanies: rules?.deliveryCompanies.length ? rules.deliveryCompanies : ['QuickBite', 'ParcelGo'],
    maxInviteValidityHours: rules?.maxInviteValidityHours ?? 168,
    approvalTimeoutSeconds: rules?.approvalTimeoutSeconds ?? 180,
  }
})
