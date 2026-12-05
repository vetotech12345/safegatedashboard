// DEVELOPMENT ONLY. Mock of domesticstaff/controller/DomesticStaffController.java (admin endpoints).

import { adminContext, audit, hasPermission, inScope, requireAdmin, toAttendance, toStaff } from '../context'
import type { MockDb, StaffRow } from '../db'
import { bodyOf, fail, matchesQuery, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { normalizeMobile, trimToNull, Validator } from '../validate'

const NOT_FOUND: [string, string] = ['STAFF_NOT_FOUND', 'This staff member is not registered.']
const CATEGORIES = ['MAID', 'DRIVER', 'COOK', 'CLEANER', 'OTHER']

interface StaffBody {
  societyId: string
  name: string
  mobile: string
  category: StaffRow['category']
  flatIds: string[]
  passNumber: string
  workingSince: string
}

function validate(db: MockDb, societyId: string, body: Partial<StaffBody>, exceptId?: string) {
  new Validator()
    .name(body.name)
    .required(body.mobile, 'mobile', 'Mobile number is required')
    .check(!!body.category && CATEGORIES.includes(body.category), 'category', 'Category is required')
    .check(!body.flatIds || body.flatIds.length <= 50, 'flatIds', 'size must be between 0 and 50')
    .maxLength(body.passNumber, 30, 'passNumber')
    .done()
  const mobile = normalizeMobile(body.mobile)
  if (db.staff.some((s) => s.societyId === societyId && s.mobile === mobile && s.id !== exceptId)) {
    throw fail.field('STAFF_MOBILE_TAKEN', 'mobile', 'A staff member with this mobile number is already registered.', 409)
  }
  const pass = trimToNull(body.passNumber)
  if (pass && db.staff.some((s) => s.societyId === societyId && s.passNumber === pass && s.id !== exceptId)) {
    throw fail.field('STAFF_PASS_TAKEN', 'passNumber', 'This pass number is already in use.', 409)
  }
  for (const flatId of body.flatIds ?? []) {
    const f = db.flats.find((x) => x.id === flatId)
    if (!f || f.societyId !== societyId || f.status !== 'ACTIVE') {
      throw fail.field('INVALID_FLAT', 'flatIds', 'Select active flats of the same society.')
    }
  }
  return { mobile, pass }
}

route('GET', '/domestic-staff', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const rows = db.staff
    .filter((s) => s.societyId === societyId)
    .filter((s) => !req.query.category || s.category === req.query.category)
    .filter((s) => matchesQuery(req.query.q, s.name, s.mobile, s.passNumber))
    .map((s) => toStaff(db, s.id))
    .filter((s) => !req.query.presence || (req.query.presence === 'INSIDE' ? s.inside : !s.inside))
    .sort((a, b) => Number(b.inside) - Number(a.inside) || a.name.localeCompare(b.name))
  return paginate(rows, page, size)
})

route('POST', '/domestic-staff', ({ req, db }) => {
  const body = bodyOf<StaffBody>(req)
  const { user, societyId } = adminContext(db, req, body.societyId)
  const { mobile, pass } = validate(db, societyId, body)
  const row: StaffRow = {
    id: newId(), societyId, createdBy: user.id, name: body.name!.trim(), mobile, category: body.category!, photoUrl: null, passNumber: pass,
    workingSince: body.workingSince || null, status: 'ACTIVE', flatIds: [...new Set(body.flatIds ?? [])], createdAt: new Date().toISOString(),
  }
  db.staff.push(row)
  audit(db, societyId, user, 'STAFF_CREATED', 'DOMESTIC_STAFF', row.id, `${row.name} registered (${row.category.toLowerCase()})`)
  return { status: 201, data: toStaff(db, row.id) }
})

route('GET', '/domestic-staff/attendance', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const from = req.query.from ? Date.parse(req.query.from) : null
  const rows = db.attendance
    .filter((a) => a.societyId === societyId)
    .filter((a) => !req.query.staffId || a.staffId === req.query.staffId)
    .filter((a) => from === null || Date.parse(a.checkInAt) >= from)
    .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((a) => toAttendance(db, a.id)) }
})

route('GET', '/domestic-staff/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toStaff(db, inScope(db.staff.find((s) => s.id === req.params.id), societyId, NOT_FOUND).id)
})

route('PUT', '/domestic-staff/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = inScope(db.staff.find((s) => s.id === req.params.id), societyId, NOT_FOUND)
  const body = bodyOf<StaffBody>(req)
  const { mobile, pass } = validate(db, societyId, body, row.id)
  Object.assign(row, { name: body.name!.trim(), mobile, category: body.category, passNumber: pass, workingSince: body.workingSince || null })
  if (body.flatIds) row.flatIds = [...new Set(body.flatIds)]
  audit(db, societyId, user, 'STAFF_UPDATED', 'DOMESTIC_STAFF', row.id, `${row.name} updated`)
  return toStaff(db, row.id)
})

route('PATCH', '/domestic-staff/:id/status', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = inScope(db.staff.find((s) => s.id === req.params.id), societyId, NOT_FOUND)
  const { status, reason } = bodyOf<{ status: 'ACTIVE' | 'INACTIVE'; reason: string }>(req)
  if (status !== 'ACTIVE' && status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  row.status = status
  audit(db, societyId, user, 'STAFF_STATUS_CHANGED', 'DOMESTIC_STAFF', row.id, `${row.name} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}${reason ? `: ${reason}` : ''}`)
  return toStaff(db, row.id)
})

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

route('POST', '/domestic-staff/:id/photo', async ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = inScope(db.staff.find((s) => s.id === req.params.id), societyId, NOT_FOUND)
  // DomesticStaffService.uploadPhoto: STAFF_EDIT, or the first photo of a person the caller registered.
  const firstPhotoOfOwnEntry = !row.photoUrl && row.createdBy === user.id && hasPermission(db, user, societyId, 'STAFF_CREATE')
  if (!firstPhotoOfOwnEntry) requireAdmin(db, user, societyId, 'STAFF_EDIT')
  const file = req.body instanceof FormData ? req.body.get('photo') : null
  if (!(file instanceof Blob)) throw fail.validation([{ field: 'photo', message: 'Choose a photo' }])
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw fail.field('UNSUPPORTED_MEDIA_TYPE', 'photo', 'Use a JPEG, PNG or WebP image.', 415)
  }
  if (file.size > 5 * 1024 * 1024) throw fail.field('FILE_TOO_LARGE', 'photo', 'The file is too large.', 413)
  // Stands in for the backend's signed file URL. Small images survive a reload; large ones last for this page only.
  row.photoUrl = file.size < 400_000 ? await readAsDataUrl(file) : URL.createObjectURL(file)
  audit(db, societyId, user, 'STAFF_UPDATED', 'DOMESTIC_STAFF', row.id, `Photo updated for ${row.name}`)
  return toStaff(db, row.id)
})

route('GET', '/domestic-staff/:id/attendance', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const staff = inScope(db.staff.find((s) => s.id === req.params.id), societyId, NOT_FOUND)
  const { page, size } = pageParams(req)
  const from = req.query.from ? Date.parse(req.query.from) : null
  const rows = db.attendance
    .filter((a) => a.staffId === staff.id)
    .filter((a) => from === null || Date.parse(a.checkInAt) >= from)
    .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((a) => toAttendance(db, a.id)) }
})
