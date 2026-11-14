// DEVELOPMENT ONLY. Mock of auth/controller/AuthController.java and users/controller/UserController.java.
// Same OTP flow as the backend dev profile: every account uses the code 123456.

import { activeMemberships, audit, authenticate, requireSuperAdmin, toUserMe } from '../context'
import { bodyOf, fail, route } from '../http'
import { newId } from '../prng'
import { normalizeMobile, Validator } from '../validate'

const MOCK_OTP = '123456'
const ACCESS_TTL_S = 900
const REFRESH_TTL_S = 30 * 24 * 3600

function token(prefix: string) {
  return `${prefix}.${newId().replace(/-/g, '')}${newId().replace(/-/g, '')}`
}

route('POST', '/auth/request-otp', ({ req, db }) => {
  const body = bodyOf<{ mobile: string; countryCode: string }>(req)
  if (!body.mobile) throw fail.validation([{ field: 'mobile', message: 'Enter a mobile number' }])
  const mobile = normalizeMobile(body.mobile)
  const user = db.users.find((u) => u.mobile === mobile)
  if (!user) {
    throw fail.notFound('USER_NOT_REGISTERED', 'This number is not registered with any society. Please contact your society office.')
  }
  if (user.status !== 'ACTIVE') {
    throw fail.forbidden('USER_INACTIVE', 'This account is inactive. Please contact your society office to reactivate it.')
  }
  if (!user.superAdmin && activeMemberships(db, user.id).length === 0) {
    throw fail.forbidden('NO_ACTIVE_MEMBERSHIP', 'Your account is not linked to an active society yet. Please contact your society office.')
  }
  const recent = db.otps.find((o) => o.mobile === mobile && Date.now() - o.createdAt < 30_000)
  if (recent) {
    const wait = Math.ceil((30_000 - (Date.now() - recent.createdAt)) / 1000)
    const error = fail.tooMany('OTP_RATE_LIMITED', `Please wait ${wait} seconds before requesting a new code.`)
    throw Object.assign(error, { retryAfter: wait })
  }
  db.otps = db.otps.filter((o) => o.mobile !== mobile)
  const requestId = newId()
  db.otps.push({ requestId, mobile, createdAt: Date.now(), attemptsLeft: 5 })
  return { requestId, resendAfterSeconds: 30, expiresInSeconds: 300 }
})

route('POST', '/auth/verify-otp', ({ req, db }) => {
  const body = bodyOf<{ mobile: string; otp: string; requestId: string }>(req)
  new Validator()
    .required(body.mobile, 'mobile', 'Enter a mobile number')
    .check(/^\d{4,8}$/.test(String(body.otp ?? '')), 'otp', 'The code must be 6 digits')
    .done()
  const mobile = normalizeMobile(body.mobile)
  const challenge = db.otps.find((o) => o.mobile === mobile && (!body.requestId || o.requestId === body.requestId))
  if (!challenge || Date.now() - challenge.createdAt > 300_000) {
    throw fail.badRequest('OTP_EXPIRED', 'This code has expired. Request a new code.')
  }
  if (challenge.attemptsLeft <= 0) throw fail.badRequest('OTP_LOCKED', 'Too many incorrect attempts. Request a new code.')
  if (body.otp !== MOCK_OTP) {
    challenge.attemptsLeft -= 1
    if (challenge.attemptsLeft <= 0) throw fail.badRequest('OTP_LOCKED', 'Too many incorrect attempts. Request a new code.')
    throw fail.badRequest('OTP_INVALID', `Incorrect code. ${challenge.attemptsLeft} attempt${challenge.attemptsLeft === 1 ? '' : 's'} left.`)
  }
  db.otps = db.otps.filter((o) => o !== challenge)
  const user = db.users.find((u) => u.mobile === mobile)!
  const session = {
    userId: user.id,
    accessToken: token('mock-at'),
    accessExpiresAt: Date.now() + ACCESS_TTL_S * 1000,
    refreshToken: token('mock-rt'),
    refreshExpiresAt: Date.now() + REFRESH_TTL_S * 1000,
    revoked: false,
    usedRefreshTokens: [],
  }
  db.sessions.push(session)
  return {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TTL_S,
    refreshExpiresIn: REFRESH_TTL_S,
    user: toUserMe(db, user, req),
  }
})

route('POST', '/auth/refresh', ({ req, db }) => {
  const { refreshToken } = bodyOf<{ refreshToken: string }>(req)
  if (!refreshToken) throw fail.validation([{ field: 'refreshToken', message: 'refreshToken is required' }])
  const reused = db.sessions.find((s) => s.usedRefreshTokens.includes(refreshToken))
  if (reused) {
    reused.revoked = true
    throw fail.unauthorized('REFRESH_TOKEN_REUSED', 'Your session has ended for security reasons. Please log in again.')
  }
  const session = db.sessions.find((s) => s.refreshToken === refreshToken)
  if (!session || session.revoked || Date.now() > session.refreshExpiresAt) {
    throw fail.unauthorized('INVALID_REFRESH_TOKEN', 'Your session has expired. Please log in again.')
  }
  const user = db.users.find((u) => u.id === session.userId)
  if (!user || user.status !== 'ACTIVE') {
    session.revoked = true
    throw fail.unauthorized('SESSION_REVOKED', 'Your session has ended. Please log in again.')
  }
  session.usedRefreshTokens.push(session.refreshToken)
  session.refreshToken = token('mock-rt')
  session.accessToken = token('mock-at')
  session.accessExpiresAt = Date.now() + ACCESS_TTL_S * 1000
  return {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TTL_S,
    refreshExpiresIn: Math.round((session.refreshExpiresAt - Date.now()) / 1000),
    user: toUserMe(db, user, req),
  }
})

route('POST', '/auth/logout', ({ req, db }) => {
  const { refreshToken } = bodyOf<{ refreshToken: string }>(req)
  const session = db.sessions.find((s) => s.refreshToken === refreshToken)
  if (session) session.revoked = true
  return { status: 204 }
})

const me = ({ req, db }: Parameters<Parameters<typeof route>[2]>[0]) => toUserMe(db, authenticate(db, req), req)
route('GET', '/users/me', me)
route('GET', '/auth/me', me)

route('PATCH', '/users/me', ({ req, db }) => {
  const user = authenticate(db, req)
  const body = bodyOf<{ name: string; email: string | null }>(req)
  new Validator().name(body.name).email(body.email).done()
  user.name = String(body.name).trim()
  user.email = body.email?.trim() || null
  user.profileComplete = true
  return toUserMe(db, user, req)
})

route('PATCH', '/users/:id/status', ({ req, db }) => {
  const actor = requireSuperAdmin(db, req)
  const body = bodyOf<{ status: 'ACTIVE' | 'INACTIVE'; reason?: string }>(req)
  if (body.status !== 'ACTIVE' && body.status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  const target = db.users.find((u) => u.id === req.params.id)
  if (!target) throw fail.notFound('USER_NOT_FOUND', 'This user does not exist.')
  if (target.id === actor.id && body.status === 'INACTIVE') throw fail.badRequest('INVALID_REQUEST', "You can't deactivate your own account.")
  target.status = body.status
  if (body.status === 'INACTIVE') db.sessions.filter((s) => s.userId === target.id).forEach((s) => (s.revoked = true))
  audit(db, null, actor, 'USER_STATUS_CHANGED', 'USER', target.id, `${target.name ?? target.mobile} ${body.status === 'ACTIVE' ? 'activated' : 'deactivated'}${body.reason ? `: ${body.reason}` : ''}`)
  return toUserMe(db, target)
})
