// DEVELOPMENT ONLY. Mock of the PROPOSED gate pass and kid exit pass API (Flutter docs/API_INTEGRATION.md
// § Gate passes, § Kid exit passes), admin side and READ-ONLY. Admin read access is a proposal
// (docs/MISSING_BACKEND_APIS.md #16); like the contract, the only list filter is `scope`.

import type { GatePass, KidExitPass } from '@/features/passes/types'
import { adminContext, flatRef, gateRef, inScope } from '../context'
import type { MockDb } from '../db'
import { fail, paginate, pageParams, route, type MockRequest } from '../http'
import type { GatePassRow, KidPassRow } from '../passesDb'

const GATE_NOT_FOUND: [string, string] = ['GATE_PASS_NOT_FOUND', 'This gate pass no longer exists.']
const KID_NOT_FOUND: [string, string] = ['KID_PASS_NOT_FOUND', 'This kid exit pass no longer exists.']

/** The contract's server job: an ACTIVE pass whose window ended unused becomes EXPIRED. */
function expireUnused(db: MockDb, now: number) {
  for (const p of db.passes.gatePasses) if (p.status === 'ACTIVE' && Date.parse(p.validUntil) < now) p.status = 'EXPIRED'
  for (const p of db.passes.kidPasses) if (p.status === 'ACTIVE' && Date.parse(p.validUntil) < now) p.status = 'EXPIRED'
}

function scopeOf(req: MockRequest): 'CURRENT' | 'PAST' {
  const scope = req.query.scope ?? 'CURRENT'
  if (scope !== 'CURRENT' && scope !== 'PAST') throw fail.validation([{ field: 'scope', message: 'scope must be CURRENT or PAST' }])
  return scope
}

function toGatePass(db: MockDb, p: GatePassRow): GatePass {
  return {
    id: p.id, code: p.code, flat: flatRef(db, p.flatId), purpose: p.purpose, items: p.items.map((i) => ({ ...i })),
    carrier: { name: p.carrierName, mobile: p.carrierMobile }, vehicleNumber: p.vehicleNumber,
    validFrom: p.validFrom, validUntil: p.validUntil, status: p.status,
    createdBy: { name: p.createdByName, mobile: p.createdByMobile }, createdAt: p.createdAt,
    checkedAt: p.checkedAt, checkedBy: p.checkedBy, gate: gateRef(db, p.gateId), rejectionReason: p.rejectionReason,
    history: p.history.map((h) => ({ ...h })),
  }
}

function toKidPass(db: MockDb, p: KidPassRow): KidExitPass {
  return {
    id: p.id, flat: flatRef(db, p.flatId), child: { memberId: p.childMemberId, name: p.childName },
    validFrom: p.validFrom, validUntil: p.validUntil, status: p.status,
    createdBy: { name: p.createdByName, mobile: p.createdByMobile }, createdAt: p.createdAt,
    companion: p.companion, note: p.note,
    exitAt: p.exitAt, exitGate: gateRef(db, p.exitGateId), exitRecordedBy: p.exitRecordedBy,
    returnAt: p.returnAt, returnRecordedBy: p.returnRecordedBy,
    history: p.history.map((h) => ({ ...h })),
  }
}

route('GET', '/gate-passes', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const now = Date.now()
  expireUnused(db, now)
  const scope = scopeOf(req)
  const mine = db.passes.gatePasses.filter((p) => p.societyId === societyId)
  const rows =
    scope === 'CURRENT'
      ? mine.filter((p) => p.status === 'ACTIVE').sort((a, b) => a.validFrom.localeCompare(b.validFrom)) // valid now first
      : mine.filter((p) => p.status !== 'ACTIVE').sort((a, b) => b.validFrom.localeCompare(a.validFrom))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((p) => toGatePass(db, p)) }
})

route('GET', '/gate-passes/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toGatePass(db, inScope(db.passes.gatePasses.find((p) => p.id === req.params.id), societyId, GATE_NOT_FOUND))
})

route('GET', '/kid-exit-passes', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const now = Date.now()
  expireUnused(db, now)
  const scope = scopeOf(req)
  const mine = db.passes.kidPasses.filter((p) => p.societyId === societyId)
  // Current: overdue first, then children out, then valid now / later (contract order).
  const rank = (p: KidPassRow) => (p.status === 'EXITED' ? (Date.parse(p.validUntil) < now ? 0 : 1) : 2)
  const rows =
    scope === 'CURRENT'
      ? mine.filter((p) => p.status === 'ACTIVE' || p.status === 'EXITED').sort((a, b) => rank(a) - rank(b) || a.validFrom.localeCompare(b.validFrom))
      : mine.filter((p) => p.status !== 'ACTIVE' && p.status !== 'EXITED').sort((a, b) => b.validFrom.localeCompare(a.validFrom))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((p) => toKidPass(db, p)) }
})

route('GET', '/kid-exit-passes/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toKidPass(db, inScope(db.passes.kidPasses.find((p) => p.id === req.params.id), societyId, KID_NOT_FOUND))
})
