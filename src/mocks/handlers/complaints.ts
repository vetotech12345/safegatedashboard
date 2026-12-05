// DEVELOPMENT ONLY. Mock of complaints/controller/ComplaintController.java (admin side).

import { COMPLAINT_TRANSITIONS, type ComplaintStatus } from '@/features/complaints/types'
import { COMPLAINT_STATUS_LABELS } from '@/types/labels'
import { adminContext, displayName, flatRef, flatResidentIds, hasPermission, inScope, notify, toComplaint, userIdsWithPermission } from '../context'
import type { UserRow } from '../db'
import { applySort, bodyOf, fail, matchesQuery, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { trimToNull, Validator } from '../validate'

const NOT_FOUND: [string, string] = ['COMPLAINT_NOT_FOUND', 'This complaint no longer exists.']

route('GET', '/complaints', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const rows = db.complaints
    .filter((c) => c.societyId === societyId)
    .filter((c) => !req.query.status || c.status === req.query.status)
    .filter((c) => !req.query.category || c.category === req.query.category)
    .filter((c) => !req.query.flatId || c.flatId === req.query.flatId)
    .filter((c) => matchesQuery(req.query.q, c.ticketNumber, c.title, flatRef(db, c.flatId).label))
  const sorted = applySort(rows, req.query.sort, ['updatedAt', 'createdAt', 'status'], (a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const result = paginate(sorted, page, size)
  return { ...result, content: result.content.map((c) => toComplaint(db, c.id)) }
})

/** ComplaintService.assignees: active staff holding COMPLAINT_EDIT, by name (for COMPLAINT_ASSIGN). */
route('GET', '/complaints/assignees', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return userIdsWithPermission(db, societyId, 'COMPLAINT_EDIT')
    .map((id) => db.users.find((u) => u.id === id))
    .filter((u): u is UserRow => !!u && u.status === 'ACTIVE')
    .map((u) => ({ id: u.id, name: displayName(u) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
})

route('GET', '/complaints/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toComplaint(db, inScope(db.complaints.find((c) => c.id === req.params.id), societyId, NOT_FOUND).id)
})

route('PUT', '/complaints/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const c = inScope(db.complaints.find((x) => x.id === req.params.id), societyId, NOT_FOUND)
  const body = bodyOf<{ assignedToUserId: string | null; adminRemarks: string | null }>(req)
  new Validator().maxLength(body.adminRemarks, 500, 'adminRemarks').done()
  // ComplaintService.update: assigning needs COMPLAINT_ASSIGN, remarks need COMPLAINT_EDIT.
  if (body.assignedToUserId && !hasPermission(db, user, societyId, 'COMPLAINT_ASSIGN')) throw fail.forbidden('ACCESS_DENIED', 'Your role may not assign complaints.')
  if (body.adminRemarks != null && !hasPermission(db, user, societyId, 'COMPLAINT_EDIT')) {
    throw fail.forbidden('ACCESS_DENIED', 'Your role may assign complaints but not change them.')
  }
  const now = new Date().toISOString()
  if (body.assignedToUserId) {
    if (!userIdsWithPermission(db, societyId, 'COMPLAINT_EDIT').includes(body.assignedToUserId)) {
      throw fail.field('INVALID_ASSIGNEE', 'assignedToUserId', 'Complaints can only be assigned to staff who handle complaints in this society.')
    }
    if (c.assignedToUserId !== body.assignedToUserId) {
      c.assignedToUserId = body.assignedToUserId
      const assignee = db.users.find((u) => u.id === body.assignedToUserId)
      c.history.push({ title: `Assigned to ${assignee?.name ?? 'administrator'}`, at: now, actor: user.name, status: c.status, description: null })
    }
  }
  if (body.adminRemarks !== undefined && body.adminRemarks !== null) c.adminRemarks = trimToNull(body.adminRemarks)
  c.updatedAt = now
  return toComplaint(db, c.id)
})

route('PATCH', '/complaints/:id/status', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const c = inScope(db.complaints.find((x) => x.id === req.params.id), societyId, NOT_FOUND)
  const body = bodyOf<{ status: ComplaintStatus; remarks: string }>(req)
  if (!body.status || !(body.status in COMPLAINT_TRANSITIONS)) throw fail.validation([{ field: 'status', message: 'status is required' }])
  new Validator().maxLength(body.remarks, 500, 'remarks').done()
  if (!COMPLAINT_TRANSITIONS[c.status].includes(body.status)) {
    throw fail.conflict('INVALID_STATUS_TRANSITION', `A complaint cannot move from ${COMPLAINT_STATUS_LABELS[c.status]} to ${COMPLAINT_STATUS_LABELS[body.status]}.`)
  }
  const now = new Date().toISOString()
  c.status = body.status
  if (body.status === 'RESOLVED') c.resolvedAt = now
  if (body.status === 'CLOSED') c.closedAt = now
  if (body.status === 'IN_PROGRESS' || body.status === 'OPEN') c.resolvedAt = null
  const remarks = trimToNull(body.remarks)
  if (remarks) c.adminRemarks = remarks
  c.history.push({ title: COMPLAINT_STATUS_LABELS[body.status], at: now, actor: user.name, status: body.status, description: remarks })
  c.updatedAt = now
  notify(db, flatResidentIds(db, [c.flatId]), 'COMPLAINT_UPDATE', `Complaint ${c.ticketNumber} is ${COMPLAINT_STATUS_LABELS[body.status].toLowerCase()}`, c.title, 'COMPLAINT', c.id)
  return toComplaint(db, c.id)
})

route('POST', '/complaints/:id/comments', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const c = inScope(db.complaints.find((x) => x.id === req.params.id), societyId, NOT_FOUND)
  const body = bodyOf<{ body: string; internal: boolean }>(req)
  new Validator().required(body.body, 'body', 'Comment is required').maxLength(body.body, 1000, 'body').done()
  const comment = { id: newId(), authorName: user.name ?? 'Society Office', body: body.body!.trim(), internal: !!body.internal, createdAt: new Date().toISOString() }
  c.comments.push(comment)
  c.updatedAt = comment.createdAt
  if (!comment.internal) {
    notify(db, flatResidentIds(db, [c.flatId]), 'COMPLAINT_UPDATE', `New comment on ${c.ticketNumber}`, comment.body.slice(0, 120), 'COMPLAINT', c.id)
  }
  return { status: 201, data: comment }
})
