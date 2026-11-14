// DEVELOPMENT ONLY. Mock of notifications/controller/NotificationController.java.

import { authenticate } from '../context'
import { bodyOf, fail, paginate, pageParams, route } from '../http'

/** notifications/enums/NotificationType.java (V9 adds PARKING_UPDATE). */
const TYPES = ['VISITOR_APPROVAL_REQUEST', 'VISITOR_APPROVED', 'VISITOR_REJECTED', 'VISITOR_CHECKED_IN', 'DELIVERY_ARRIVAL', 'DOMESTIC_HELP_ARRIVAL', 'COMPLAINT_UPDATE', 'ANNOUNCEMENT', 'GENERAL', 'PARKING_UPDATE']

route('GET', '/notifications', ({ req, db }) => {
  const user = authenticate(db, req)
  const { page, size } = pageParams(req)
  const rows = db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map(({ userId: _u, ...n }) => n) }
})

route('GET', '/notifications/unread-count', ({ req, db }) => {
  const user = authenticate(db, req)
  return { count: db.notifications.filter((n) => n.userId === user.id && !n.read).length }
})

const markRead = ({ req, db }: Parameters<Parameters<typeof route>[2]>[0]) => {
  const user = authenticate(db, req)
  const n = db.notifications.find((x) => x.id === req.params.id && x.userId === user.id)
  if (!n) throw fail.notFound('NOT_FOUND', "We couldn't find what you were looking for.")
  n.read = true
  return { status: 204 }
}
route('POST', '/notifications/:id/read', markRead)
route('PATCH', '/notifications/:id/read', markRead)

route('POST', '/notifications/read-all', ({ req, db }) => {
  const user = authenticate(db, req)
  db.notifications.filter((n) => n.userId === user.id).forEach((n) => (n.read = true))
  return { status: 204 }
})

route('GET', '/users/me/notification-preferences', ({ req, db }) => {
  const user = authenticate(db, req)
  const saved = db.notificationPrefs[user.id] ?? {}
  return Object.fromEntries(TYPES.map((t) => [t, t === 'VISITOR_APPROVAL_REQUEST' ? true : (saved[t] ?? true)]))
})

route('PUT', '/users/me/notification-preferences', ({ req, db }) => {
  const user = authenticate(db, req)
  const body = bodyOf<Record<string, boolean>>(req)
  const next: Record<string, boolean> = {}
  for (const t of TYPES) next[t] = t === 'VISITOR_APPROVAL_REQUEST' ? true : body[t] !== false
  db.notificationPrefs[user.id] = next
  return next
})
