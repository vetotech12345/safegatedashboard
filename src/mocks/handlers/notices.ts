// DEVELOPMENT ONLY. Mock of notices/controller/NoticeController.java (admin side).

import { adminContext, audit, flatResidentIds, hasPermission, inScope, notify, requireAdmin, toNotice } from '../context'
import type { MockDb, NoticeRow } from '../db'
import { bodyOf, fail, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { trimToNull, Validator } from '../validate'

const NOT_FOUND: [string, string] = ['NOTICE_NOT_FOUND', 'This notice no longer exists.']
const CATEGORIES = ['GENERAL', 'MAINTENANCE', 'EVENT', 'FINANCE', 'SAFETY']
const AUDIENCES = ['ALL', 'RESIDENTS', 'GUARDS', 'TOWERS']

interface NoticeBody {
  societyId: string
  title: string
  body: string
  category: NoticeRow['category']
  important: boolean
  audience: NoticeRow['audienceType']
  towerIds: string[]
  postedBy: string
  publish: boolean
}

function findNotice(db: MockDb, id: string, societyId: string) {
  const n = db.notices.find((x) => x.id === id && !x.deleted)
  return inScope(n, societyId, NOT_FOUND)
}

function validate(db: MockDb, societyId: string, body: Partial<NoticeBody>) {
  new Validator()
    .required(body.title, 'title', 'Title is required')
    .maxLength(body.title, 150, 'title')
    .required(body.body, 'body', 'Message is required')
    .maxLength(body.body, 5000, 'body')
    .check(!!body.category && CATEGORIES.includes(body.category), 'category', 'Category is required')
    .check(!body.audience || AUDIENCES.includes(body.audience), 'audience', 'Invalid audience')
    .maxLength(body.postedBy, 80, 'postedBy')
    .done()
  if (body.audience === 'TOWERS') {
    if (!body.towerIds?.length) throw fail.field('VALIDATION_FAILED', 'towerIds', 'Select at least one tower for a tower notice')
    if (body.towerIds.some((id) => !db.towers.some((t) => t.id === id && t.societyId === societyId))) {
      throw fail.field('VALIDATION_FAILED', 'towerIds', 'Select towers of this society')
    }
  }
}

function apply(row: NoticeRow, body: Partial<NoticeBody>) {
  row.title = body.title!.trim()
  row.body = body.body!.trim()
  row.category = body.category!
  row.important = !!body.important
  row.audienceType = body.audience ?? 'RESIDENTS'
  row.towerIds = row.audienceType === 'TOWERS' ? [...new Set(body.towerIds ?? [])] : []
  row.postedBy = trimToNull(body.postedBy) ?? row.postedBy
  row.updatedAt = new Date().toISOString()
}

function audienceUserIds(db: MockDb, n: NoticeRow) {
  const residents = () => {
    const flats = db.flats.filter((f) => f.societyId === n.societyId && (n.audienceType !== 'TOWERS' || n.towerIds.includes(f.towerId))).map((f) => f.id)
    return flatResidentIds(db, flats)
  }
  const guards = () => db.guards.filter((g) => g.societyId === n.societyId && g.status === 'ACTIVE').map((g) => g.userId)
  if (n.audienceType === 'GUARDS') return guards()
  if (n.audienceType === 'ALL') return [...residents(), ...guards()]
  return residents()
}

function publish(db: MockDb, n: NoticeRow) {
  n.status = 'PUBLISHED'
  n.publishedAt = new Date().toISOString()
  n.updatedAt = n.publishedAt
  notify(db, audienceUserIds(db, n), 'ANNOUNCEMENT', n.important ? `Important: ${n.title}` : n.title, n.body.slice(0, 120), 'NOTICE', n.id)
}

route('GET', '/notices', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const includeDrafts = req.query.includeDrafts === 'true'
  const rows = db.notices
    .filter((n) => n.societyId === societyId && !n.deleted)
    .filter((n) => includeDrafts || n.status === 'PUBLISHED')
    .filter((n) => !req.query.category || n.category === req.query.category)
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'DRAFT' ? -1 : 1) || (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((n) => toNotice(db, n.id, user.id)) }
})

route('GET', '/notices/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  return toNotice(db, findNotice(db, req.params.id, societyId).id, user.id)
})

route('POST', '/notices', ({ req, db }) => {
  const body = bodyOf<NoticeBody>(req)
  const { user, societyId } = adminContext(db, req, body.societyId)
  if (body.publish) requireAdmin(db, user, societyId, 'NOTICE_PUBLISH')
  validate(db, societyId, body)
  const now = new Date().toISOString()
  const row: NoticeRow = {
    id: newId(), societyId, createdBy: user.id, title: '', body: '', category: 'GENERAL', publishedAt: null, postedBy: 'Society Office', important: false,
    audienceType: 'RESIDENTS', towerIds: [], status: 'DRAFT', attachments: [], createdAt: now, updatedAt: now, deleted: false,
  }
  apply(row, body)
  db.notices.push(row)
  audit(db, societyId, user, 'NOTICE_CREATED', 'NOTICE', row.id, `Notice "${row.title}" created`)
  if (body.publish) {
    publish(db, row)
    audit(db, societyId, user, 'NOTICE_PUBLISHED', 'NOTICE', row.id, `Notice "${row.title}" published`)
  }
  return { status: 201, data: toNotice(db, row.id, user.id) }
})

route('PUT', '/notices/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findNotice(db, req.params.id, societyId)
  const body = bodyOf<NoticeBody>(req)
  validate(db, societyId, body)
  apply(row, body)
  audit(db, societyId, user, 'NOTICE_UPDATED', 'NOTICE', row.id, `Notice "${row.title}" updated`)
  return toNotice(db, row.id, user.id)
})

route('POST', '/notices/:id/publish', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findNotice(db, req.params.id, societyId)
  if (row.status === 'PUBLISHED') throw fail.conflict('NOTICE_ALREADY_PUBLISHED', 'This notice is already published.')
  publish(db, row)
  audit(db, societyId, user, 'NOTICE_PUBLISHED', 'NOTICE', row.id, `Notice "${row.title}" published`)
  return toNotice(db, row.id, user.id)
})

route('DELETE', '/notices/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findNotice(db, req.params.id, societyId)
  row.deleted = true
  audit(db, societyId, user, 'NOTICE_DELETED', 'NOTICE', row.id, `Notice "${row.title}" deleted`)
  return { status: 204 }
})

route('POST', '/notices/:id/attachments', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findNotice(db, req.params.id, societyId)
  // NoticeService.requireForAttachment: NOTICE_EDIT, or the author's own draft with NOTICE_CREATE.
  const ownDraft = row.status === 'DRAFT' && row.createdBy === user.id && hasPermission(db, user, societyId, 'NOTICE_CREATE')
  if (!ownDraft) requireAdmin(db, user, societyId, 'NOTICE_EDIT')
  const file = req.body instanceof FormData ? req.body.get('file') : null
  if (!(file instanceof Blob)) throw fail.validation([{ field: 'file', message: 'Choose a file' }])
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw fail.field('UNSUPPORTED_MEDIA_TYPE', 'file', 'Attach a PDF, JPEG, PNG or WebP file.', 415)
  }
  if (file.size > 10 * 1024 * 1024) throw fail.field('FILE_TOO_LARGE', 'file', 'The file is too large.', 413)
  const name = trimToNull(req.query.name) ?? (file instanceof File ? file.name : 'Attachment')
  const kb = Math.max(1, Math.round(file.size / 1024))
  row.attachments.push({ id: newId(), name, url: URL.createObjectURL(file), size: kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB` })
  row.updatedAt = new Date().toISOString()
  audit(db, societyId, user, 'NOTICE_UPDATED', 'NOTICE', row.id, `Attachment "${name}" added to "${row.title}"`)
  return toNotice(db, row.id, user.id)
})
