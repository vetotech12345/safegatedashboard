// DEVELOPMENT ONLY. Fictional vehicles and parking data for the mock API (never bundled in production).
// Greenwood Residency gets a full inventory with every state the admin screens can show; Lakeview Towers a small
// one (tenant isolation); the other societies none (empty states). All numbers, names and amounts are invented.

import type { PaymentMethod, VehicleCategory, VehicleType } from '@/features/parking/types'
import type { MockDb, UserRow } from './db'
import type {
  AllocationRow,
  AreaRow,
  ParkingSettingsRow,
  ParkingState,
  PaymentRow,
  PermitRow,
  RateRow,
  RequestRow,
  SessionRow,
  SlotRow,
  VehicleRow,
} from './parkingDb'
import { calculate, defaultSettings, issueReceipt, permitNumber, requestNumber, sessionMoney } from './parkingModel'
import { createRandom } from './prng'

const CARS: [string, string][] = [
  ['Hyundai', 'Creta'], ['Maruti Suzuki', 'Swift'], ['Tata', 'Nexon'], ['Honda', 'City'], ['Mahindra', 'XUV700'], ['Kia', 'Seltos'],
  ['Toyota', 'Innova Crysta'], ['Maruti Suzuki', 'Baleno'], ['Hyundai', 'i20'], ['Tata', 'Punch'], ['Skoda', 'Slavia'], ['MG', 'Hector'],
]
const TWO_WHEELERS: [string, string, VehicleType][] = [
  ['Honda', 'Activa', 'SCOOTER'], ['TVS', 'Jupiter', 'SCOOTER'], ['Bajaj', 'Pulsar', 'BIKE'], ['Royal Enfield', 'Classic 350', 'BIKE'], ['Hero', 'Splendor', 'BIKE'], ['Ather', '450X', 'SCOOTER'],
]
const COLORS = ['White', 'Silver', 'Grey', 'Black', 'Red', 'Blue', 'Brown']
const VISITOR_NAMES = ['Rohit Verma', 'Sunita Rao', 'Deepak Jain', 'Anil Kapoor', 'Meena Iyer', 'Farah Khan', 'Gopal Das', 'Lalit Mehra', 'Payal Shah', 'Irfan Qureshi', 'Tara Menon', 'Vinod Pillai']
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'
const GATE_METHODS: PaymentMethod[] = ['CASH', 'UPI_AT_GATE', 'CARD_AT_GATE', 'UPI_AT_GATE', 'CASH']

export function emptyParkingState(nowMs: number): ParkingState {
  return { settings: [], vehicles: [], areas: [], slots: [], allocations: [], permits: [], requests: [], sessions: [], rates: [], payments: [], receipts: [], counters: {}, nextSimulationAt: nowMs + 50_000 }
}

export function seedParking(db: MockDb, now: Date) {
  const rnd = createRandom(20261113)
  const nowMs = now.getTime()
  const iso = (ms: number) => new Date(ms).toISOString()
  const MIN = 60_000
  const HOUR = 60 * MIN
  const dayAt = (daysAgo: number, hour: number, minute = 0) => {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - daysAgo)
    d.setHours(hour, minute, 0, 0)
    return d.getTime()
  }
  const state = emptyParkingState(nowMs)
  db.parking = state

  const usedNumbers = new Set<string>()
  const plate = (state: string, rto: string) => {
    for (;;) {
      const n = `${state}${rto}${LETTERS[rnd.int(0, 22)]}${LETTERS[rnd.int(0, 22)]}${rnd.int(1000, 9999)}`
      if (!usedNumbers.has(n)) {
        usedNumbers.add(n)
        return n
      }
    }
  }
  const randomPlate = () => plate(rnd.pick(['MH', 'MH', 'MH', 'KA', 'GJ', 'DL']), String(rnd.int(1, 48)).padStart(2, '0'))
  const userByMobile = (m: string) => db.users.find((u) => u.mobile === m)

  // ================================================================ builders
  const addArea = (societyId: string, a: Pick<AreaRow, 'code' | 'name' | 'level' | 'usage' | 'vehicleTypes' | 'description'> & { status?: AreaRow['status']; daysAgo?: number }) => {
    const at = iso(dayAt(a.daysAgo ?? 150, 11))
    const row: AreaRow = { id: rnd.uuid(), societyId, code: a.code, name: a.name, level: a.level, description: a.description, usage: a.usage, vehicleTypes: a.vehicleTypes, status: a.status ?? 'ACTIVE', createdAt: at, updatedAt: at }
    state.areas.push(row)
    return row
  }
  const addSlots = (area: AreaRow, prefix: string, from: number, to: number, pad: number, vehicleType: VehicleType, usage = area.usage) => {
    const out: SlotRow[] = []
    for (let i = from; i <= to; i++) {
      const row: SlotRow = { id: rnd.uuid(), societyId: area.societyId, areaId: area.id, number: `${prefix}${String(i).padStart(pad, '0')}`, vehicleType, usage, operationalStatus: 'ACTIVE', outOfServiceReason: null, notes: null, createdAt: area.createdAt, updatedAt: area.createdAt }
      state.slots.push(row)
      out.push(row)
    }
    return out
  }
  const slotNo = (societyId: string, number: string) => state.slots.find((s) => s.societyId === societyId && s.number === number)!

  const addVehicle = (societyId: string, v: Partial<VehicleRow> & { registrationNumber: string; vehicleType: VehicleType; category: VehicleCategory }, reviewer: string) => {
    const created = v.createdAt ? Date.parse(v.createdAt) : dayAt(rnd.int(20, 140), rnd.int(9, 19), rnd.int(0, 59))
    const status = v.registrationStatus ?? 'APPROVED'
    const row: VehicleRow = {
      id: rnd.uuid(), societyId, make: null, model: null, color: null, flatId: null, ownerName: null, active: true, numberFormat: null,
      registrationStatus: status,
      submittedAt: status === 'NOT_SUBMITTED' ? null : iso(created + 5 * MIN),
      reviewedAt: status === 'PENDING' || status === 'NOT_SUBMITTED' ? null : iso(created + rnd.int(2, 30) * HOUR),
      reviewedBy: status === 'PENDING' || status === 'NOT_SUBMITTED' ? null : reviewer,
      remarks: null,
      createdAt: iso(created), updatedAt: iso(created),
      ...v,
    }
    state.vehicles.push(row)
    return row
  }

  const addAllocation = (a: Partial<AllocationRow> & Pick<AllocationRow, 'societyId' | 'slotId' | 'allocationType' | 'validFrom'>) => {
    const row: AllocationRow = { id: rnd.uuid(), status: 'ACTIVE', flatId: null, vehicleId: null, validUntil: null, requestId: null, notes: null, endReason: null, createdAt: a.validFrom, ...a }
    state.allocations.push(row)
    return row
  }
  const addPermit = (p: Partial<PermitRow> & Pick<PermitRow, 'societyId' | 'type' | 'vehicleNumber' | 'validFrom'>) => {
    const row: PermitRow = {
      id: rnd.uuid(), permitNumber: permitNumber(db, p.societyId, p.type), status: 'ACTIVE', holderName: null, vehicleType: null, vehicleId: null, flatId: null, slotId: null, areaId: null,
      allocationId: null, validUntil: null, issuedBy: 'Society Office', conditions: [], revokedAt: null, revokeReason: null, ...p,
    }
    state.permits.push(row)
    return row
  }
  /** Allocation + permit for a registered vehicle (ParkingAllocationService.create with issuePermit). */
  const allocateVehicle = (v: VehicleRow, slot: SlotRow, type: AllocationRow['allocationType'], permitType: PermitRow['type'], holder: string | null, extra: Partial<AllocationRow> = {}) => {
    const allocation = addAllocation({ societyId: v.societyId, slotId: slot.id, allocationType: type, flatId: v.flatId, vehicleId: v.id, validFrom: v.reviewedAt ?? v.createdAt, ...extra })
    const permitStatus = allocation.status === 'SUSPENDED' ? 'SUSPENDED' : allocation.status === 'PENDING' ? 'PENDING_PAYMENT' : allocation.status === 'ACTIVE' ? 'ACTIVE' : allocation.status === 'EXPIRED' ? 'EXPIRED' : 'REVOKED'
    const permit = addPermit({
      societyId: v.societyId, type: permitType, status: permitStatus, holderName: holder, vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType, vehicleId: v.id, flatId: v.flatId,
      slotId: slot.id, areaId: slot.areaId, allocationId: allocation.id, validFrom: allocation.validFrom, validUntil: allocation.validUntil,
      revokedAt: permitStatus === 'REVOKED' ? allocation.validUntil : null, revokeReason: permitStatus === 'REVOKED' ? allocation.endReason : null,
    })
    return { allocation, permit }
  }

  const addSession = (s: Partial<SessionRow> & Pick<SessionRow, 'societyId' | 'vehicleNumber' | 'vehicleType' | 'category' | 'entryAt'>) => {
    const row: SessionRow = {
      id: rnd.uuid(), vehicleId: null, visitorId: null, visitorName: null, flatId: null, slotId: null, permitId: null, entryGateId: null, exitGateId: null, exitAt: null,
      cancelledAt: null, cancelReason: null, validUntil: null, status: 'ACTIVE', rateId: null, finalPaise: null, paidPaise: 0, recordedBy: null, exitRecordedBy: null,
      emergencyOverride: false, overrideReason: null, parkingRequestId: null, ...s,
    }
    if (row.exitAt) {
      row.status = 'COMPLETED'
      row.exitGateId ??= row.entryGateId
      row.exitRecordedBy ??= row.recordedBy
    }
    state.sessions.push(row)
    return row
  }

  /** Gate payment of the whole outstanding amount, confirmed at `atMs`, with its receipt. */
  const payAtGate = (s: SessionRow, method: PaymentMethod, atMs: number, actor: string) => {
    const m = sessionMoney(db, s, atMs)!
    const currency = 'INR'
    const p: PaymentRow = {
      id: rnd.uuid(), societyId: s.societyId, status: 'PAID', amountPaise: m.outstanding, currency, method, purpose: 'SESSION', sessionId: s.id, permitId: null, flatId: s.flatId,
      vehicleNumber: s.vehicleNumber, description: `Parking session · ${s.vehicleNumber}`, reference: method === 'CASH' ? null : `TXN${rnd.int(100000000, 999999999)}`,
      payerName: s.visitorName, createdAt: iso(atMs), paidAt: iso(atMs), refundedAt: null, recordedBy: actor, confirmedBy: actor, statusReason: null, receiptId: null,
      history: [
        { type: 'CREATED', status: 'PENDING', amountPaise: m.outstanding, method, reference: null, reason: null, actor, at: iso(atMs) },
        { type: 'CONFIRMED', status: 'PAID', amountPaise: m.outstanding, method, reference: null, reason: null, actor, at: iso(atMs) },
      ],
    }
    if (m.outstanding === 0) return null
    state.payments.push(p)
    issueReceipt(db, p, actor, iso(atMs))
    s.paidPaise += m.outstanding
    return p
  }

  const addRate = (societyId: string, r: Partial<RateRow> & Pick<RateRow, 'code' | 'name' | 'appliesTo' | 'billingUnit' | 'amountPaise'>) => {
    const row: RateRow = {
      id: rnd.uuid(), societyId, description: null, areaId: null, vehicleType: null, freeMinutes: 0, gracePeriodMinutes: 0, maxPerDayPaise: null, overstayHourlyPaise: null,
      taxPercent: 18, taxLabel: 'GST 18%', effectiveFrom: iso(dayAt(120, 0)), effectiveUntil: null, active: true, createdAt: iso(dayAt(120, 10)), ...r,
    }
    state.rates.push(row)
    return row
  }

  // ================================================================ Greenwood Residency
  const gw = db.societies.find((s) => s.code === 'GREENWOOD')!
  const G = gw.id
  const gwAdmin = userByMobile('9876500100')
  const office = gwAdmin?.name ?? 'Society Office'
  const [mainGate, serviceGate] = db.gates.filter((g) => g.societyId === G && g.status === 'ACTIVE')
  const ramesh = userByMobile('9876500001')?.name ?? 'Ramesh Yadav'
  const suresh = userByMobile('9876500003')?.name ?? 'Suresh Patil'
  const guardFor = (hour: number) => (hour >= 8 && hour < 20 ? { name: ramesh, gate: mainGate.id } : { name: suresh, gate: serviceGate?.id ?? mainGate.id })

  // Guards: the V9 toggle. Ramesh (dev seed guard) has it; Suresh does not (pre-V9 guard).
  const rameshGuard = db.guards.find((g) => g.userId === userByMobile('9876500001')?.id)
  if (rameshGuard && !rameshGuard.permissions.includes('VEHICLE_ENTRY')) rameshGuard.permissions.push('VEHICLE_ENTRY')

  const gwSettings: ParkingSettingsRow = {
    ...defaultSettings(G),
    visitorParkingEnabled: true,
    visitorParkingAutoApprove: false,
    maxVisitorParkingHours: 6,
    paidParkingEnabled: true,
    externalPaidParkingAllowed: true,
    freeGraceMinutes: 15,
    maxVehiclesPerFlat: 3,
    maxTemporaryPermitDays: 30,
    emergencyOverrideAllowed: true,
    rules: [
      'Park only in your allotted slot.',
      'Visitor vehicles need a valid visitor parking pass.',
      'Two-wheelers must use the two-wheeler bays in Basement 2.',
      'Speed limit inside the premises: 10 km/h.',
    ],
    updatedAt: iso(dayAt(18, 16, 5)),
  }
  state.settings.push(gwSettings)

  const b1 = addArea(G, { code: 'B1', name: 'Basement 1', level: 'B1', usage: 'RESIDENT', vehicleTypes: ['CAR'], description: 'Covered resident parking below Towers A and B.' })
  const b2 = addArea(G, { code: 'B2', name: 'Basement 2', level: 'B2', usage: 'RESIDENT', vehicleTypes: ['BIKE', 'CAR', 'SCOOTER'], description: 'Resident cars and two-wheeler bays below Tower C.' })
  const vis = addArea(G, { code: 'VIS', name: 'Visitor parking', level: 'G', usage: 'VISITOR', vehicleTypes: ['BIKE', 'CAR'], description: 'Next to the Main Gate. Visitor passes only.' })
  const paid = addArea(G, { code: 'PAID', name: 'Paid parking (gate side)', level: 'G', usage: 'PAID', vehicleTypes: ['BIKE', 'CAR'], description: 'Hourly paid parking for visitors and the public.' })
  const soc = addArea(G, { code: 'SOC', name: 'Society reserved', level: 'G', usage: 'RESERVED', vehicleTypes: ['CAR', 'OTHER'], description: 'Society, staff, service and emergency vehicles.' })
  const open = addArea(G, { code: 'OPEN', name: 'Open parking (east)', level: 'G', usage: 'COMMON', vehicleTypes: ['CAR'], description: 'Flexible common-use bays.' })
  const old = addArea(G, { code: 'OLD', name: 'Old surface parking', level: 'G', usage: 'RESIDENT', vehicleTypes: ['CAR'], description: 'Closed for the clubhouse extension.', status: 'INACTIVE', daysAgo: 300 })

  const b1Slots = addSlots(b1, 'B1-', 1, 40, 3, 'CAR')
  const b2Cars = addSlots(b2, 'B2-', 1, 24, 3, 'CAR')
  const b2Two = addSlots(b2, 'B2-T', 1, 16, 2, 'BIKE')
  const visCars = addSlots(vis, 'V-', 1, 12, 2, 'CAR')
  addSlots(vis, 'V-T', 1, 6, 1, 'BIKE')
  const paidCars = addSlots(paid, 'P-', 1, 10, 2, 'CAR')
  const paidTwo = addSlots(paid, 'P-T', 1, 4, 1, 'BIKE')
  const [s01, s02, s03, s04] = [
    ...addSlots(soc, 'S-0', 1, 1, 1, 'CAR', 'SOCIETY'),
    ...addSlots(soc, 'S-0', 2, 2, 1, 'CAR', 'STAFF'),
    ...addSlots(soc, 'S-0', 3, 3, 1, 'OTHER', 'SERVICE'),
    ...addSlots(soc, 'S-0', 4, 4, 1, 'CAR', 'EMERGENCY'),
  ]
  addSlots(soc, 'S-0', 5, 6, 1, 'CAR', 'RESERVED')
  addSlots(open, 'O-', 1, 8, 2, 'CAR')
  addSlots(old, 'OS-', 1, 4, 2, 'CAR')
  Object.assign(slotNo(G, 'B1-013'), { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: 'Water seepage — repair scheduled', updatedAt: iso(dayAt(3, 10)) })
  Object.assign(slotNo(G, 'V-07'), { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: 'Bay markings being repainted', updatedAt: iso(dayAt(1, 9)) })
  slotNo(G, 'S-05').notes = 'Kept free for the society event van'

  // Rates
  const pubCar = addRate(G, { code: 'PUB-CAR-HR', name: 'Public car · hourly', description: 'Paid bays at the gate.', areaId: paid.id, vehicleType: 'CAR', appliesTo: 'PUBLIC', billingUnit: 'HOURLY', amountPaise: 3000, gracePeriodMinutes: 10, maxPerDayPaise: 30000 })
  const pubTwo = addRate(G, { code: 'PUB-2W-HR', name: 'Public two-wheeler · hourly', areaId: paid.id, vehicleType: 'BIKE', appliesTo: 'PUBLIC', billingUnit: 'HOURLY', amountPaise: 1000, gracePeriodMinutes: 10, maxPerDayPaise: 10000 })
  addRate(G, { code: 'VIS-CAR-DAY', name: 'Visitor car · daily', description: 'Paid visitor parking beyond the free visitor bays.', vehicleType: 'CAR', appliesTo: 'VISITOR', billingUnit: 'DAILY', amountPaise: 15000, freeMinutes: 120, overstayHourlyPaise: 5000 })
  const resMonthly = addRate(G, { code: 'RES-CAR-MON', name: 'Resident extra car · monthly', description: 'Monthly permit for a second or third car.', vehicleType: 'CAR', appliesTo: 'RESIDENT', billingUnit: 'MONTHLY', amountPaise: 150000 })
  addRate(G, { code: 'PUB-CAR-2025', name: 'Public car · hourly (2025 tariff)', vehicleType: 'CAR', appliesTo: 'PUBLIC', billingUnit: 'HOURLY', amountPaise: 2500, maxPerDayPaise: 25000, active: false, effectiveFrom: iso(dayAt(400, 0)), effectiveUntil: iso(dayAt(120, 0)), createdAt: iso(dayAt(400, 10)) })

  // Resident vehicles: one car per flat for the first flats with residents, a two-wheeler for every third.
  const residency = db.residencies.filter((r) => r.societyId === G && r.status === 'ACTIVE')
  const flatIds = [...new Set(residency.map((r) => r.flatId))]
  const nameOfFlat = (flatId: string) => {
    const r = residency.find((x) => x.flatId === flatId && x.primary) ?? residency.find((x) => x.flatId === flatId)
    return db.users.find((u) => u.id === r?.userId)?.name ?? 'Resident'
  }
  const aarav = userByMobile('9876543210')
  const neha = userByMobile('9876500004')
  const flatOf = (u: UserRow | undefined) => residency.find((r) => r.userId === u?.id)?.flatId
  const aaravFlat = flatOf(aarav)!
  const nehaFlat = flatOf(neha)!
  const orderedFlats = [aaravFlat, nehaFlat, ...flatIds.filter((f) => f !== aaravFlat && f !== nehaFlat)].slice(0, 44)

  /** Resident vehicle; make/model/type are picked consistently unless the caller gives them. */
  const resident = (flatId: string, v: Partial<VehicleRow> & { registrationNumber?: string; vehicleType?: VehicleType }) => {
    let make: string
    let model: string
    let type: VehicleType = 'CAR'
    if (v.vehicleType && v.vehicleType !== 'CAR') [make, model, type] = rnd.pick(TWO_WHEELERS)
    else [make, model] = rnd.pick(CARS)
    return addVehicle(
      G,
      { registrationNumber: v.registrationNumber ?? plate('MH', rnd.pick(['12', '14'])), category: 'RESIDENT', flatId, make, model, color: rnd.pick(COLORS), ...v, vehicleType: v.make ? (v.vehicleType ?? type) : type },
      office,
    )
  }

  const aaravCar = resident(aaravFlat, { registrationNumber: 'MH12AB1234', vehicleType: 'CAR', make: 'Hyundai', model: 'Creta', color: 'White' })
  usedNumbers.add('MH12AB1234')
  const aaravScooter = resident(aaravFlat, { registrationNumber: 'MH12XY4321', vehicleType: 'SCOOTER', make: 'Honda', model: 'Activa', color: 'Grey', registrationStatus: 'PENDING', createdAt: iso(nowMs - 2 * HOUR) })
  usedNumbers.add('MH12XY4321')
  const nehaCar = resident(nehaFlat, { registrationNumber: 'MH14CD5678', vehicleType: 'CAR', make: 'Maruti Suzuki', model: 'Swift', color: 'Red' })
  const nehaNexon = resident(nehaFlat, { registrationNumber: 'MH14EF9012', vehicleType: 'CAR', make: 'Tata', model: 'Nexon', color: 'Blue', createdAt: iso(dayAt(2, 18)) })
  usedNumbers.add('MH14CD5678').add('MH14EF9012')

  const residentCars: VehicleRow[] = [aaravCar, nehaCar]
  const residentTwo: VehicleRow[] = []
  orderedFlats.slice(2).forEach((flatId, i) => {
    const special = i === 4 ? 'PENDING' : i === 9 ? 'PENDING' : i === 13 ? 'REJECTED' : i === 17 ? 'SUSPENDED' : i === 21 ? 'NOT_SUBMITTED' : i === 26 ? 'PENDING' : 'APPROVED'
    const car = resident(flatId, {
      vehicleType: 'CAR',
      registrationStatus: special,
      ...(special === 'PENDING' ? { createdAt: iso(nowMs - rnd.int(3, 40) * HOUR) } : {}),
      ...(special === 'REJECTED' ? { remarks: 'RC copy does not match the flat owner. Please upload the correct document.' } : {}),
      ...(special === 'SUSPENDED' ? { remarks: 'Repeatedly parked in the visitor bays.' } : {}),
    })
    if (special === 'APPROVED' || special === 'SUSPENDED') residentCars.push(car)
    if (i % 3 === 0) {
      const two = resident(flatId, { vehicleType: rnd.pick(['BIKE', 'SCOOTER'] as VehicleType[]) })
      residentTwo.push(two)
    }
  })
  // A sold car kept for history (inactive) and the allocation it held.
  const sold = resident(orderedFlats[30], { vehicleType: 'CAR', active: false, remarks: null, createdAt: iso(dayAt(200, 10)) })

  // Allocations: approved resident cars → B1 then B2; two-wheelers → B2-T.
  const freeCarSlots = [...b1Slots.filter((s) => s.number !== 'B1-013'), ...b2Cars.slice(0, 18)]
  const permitOfVehicle = new Map<string, PermitRow>()
  const slotOfVehicle = new Map<string, SlotRow>()
  residentCars.forEach((car, i) => {
    const slot = car === aaravCar ? slotNo(G, 'B1-012') : freeCarSlots.filter((s) => s.number !== 'B1-012')[i]
    const suspended = car.registrationStatus === 'SUSPENDED'
    const { permit } = allocateVehicle(car, slot, 'PERMANENT', 'RESIDENT', nameOfFlat(car.flatId!), suspended ? { status: 'SUSPENDED' } : {})
    permitOfVehicle.set(car.id, permit)
    slotOfVehicle.set(car.id, slot)
  })
  residentTwo.forEach((two, i) => {
    if (i >= b2Two.length) return
    const { permit } = allocateVehicle(two, b2Two[i], 'PERMANENT', 'RESIDENT', nameOfFlat(two.flatId!))
    permitOfVehicle.set(two.id, permit)
    slotOfVehicle.set(two.id, b2Two[i])
  })
  // History: the sold car's allocation was revoked; a past temporary allocation expired.
  allocateVehicle(sold, slotNo(G, 'B2-024'), 'PERMANENT', 'RESIDENT', nameOfFlat(sold.flatId!), { status: 'REVOKED', validFrom: iso(dayAt(190, 12)), validUntil: iso(dayAt(40, 10)), endReason: 'Vehicle sold' })
  addAllocation({ societyId: G, slotId: slotNo(G, 'B2-023').id, allocationType: 'TEMPORARY', status: 'EXPIRED', flatId: orderedFlats[6], validFrom: iso(dayAt(24, 10)), validUntil: iso(dayAt(17, 10)), notes: 'Relatives visiting', endReason: 'Ended on schedule' })
  // Live temporary allocation (no vehicle yet).
  addAllocation({ societyId: G, slotId: slotNo(G, 'B2-022').id, allocationType: 'TEMPORARY', flatId: orderedFlats[8], validFrom: iso(dayAt(1, 10)), validUntil: iso(dayAt(-5, 10)), notes: 'Relatives visiting for a week' })

  // Society, staff, service and emergency vehicles.
  const societyVehicles = [
    addVehicle(G, { registrationNumber: 'MH12SV1001', vehicleType: 'CAR', category: 'SOCIETY', make: 'Tata', model: 'Ace', color: 'White', ownerName: 'Society maintenance team', createdAt: iso(dayAt(140, 11)) }, office),
    addVehicle(G, { registrationNumber: 'MH12SV1002', vehicleType: 'CAR', category: 'STAFF', make: 'Maruti Suzuki', model: 'Alto', color: 'Silver', ownerName: 'Security supervisor', createdAt: iso(dayAt(139, 11)) }, office),
    addVehicle(G, { registrationNumber: 'MH12SV1003', vehicleType: 'OTHER', category: 'SERVICE', make: 'Ashok Leyland', model: 'Dost', color: 'Green', ownerName: 'Waste collection contractor', createdAt: iso(dayAt(138, 11)) }, office),
    addVehicle(G, { registrationNumber: 'MH12SV1004', vehicleType: 'CAR', category: 'EMERGENCY', make: 'Force', model: 'Traveller Ambulance', color: 'White', ownerName: 'Community ambulance', createdAt: iso(dayAt(137, 11)) }, office),
  ]
  societyVehicles.forEach((v) => usedNumbers.add(v.registrationNumber))
  const socPermitType = { SOCIETY: 'SOCIETY', STAFF: 'STAFF', SERVICE: 'SERVICE', EMERGENCY: 'EMERGENCY' } as const
  societyVehicles.forEach((v, i) => {
    const { permit } = allocateVehicle(v, [s01, s02, s03, s04][i], 'SOCIETY', socPermitType[v.category as keyof typeof socPermitType], v.ownerName)
    permitOfVehicle.set(v.id, permit)
    slotOfVehicle.set(v.id, [s01, s02, s03, s04][i])
  })
  // A frequent visitor (caregiver) registered by the office; a monthly paid parker.
  addVehicle(G, { registrationNumber: plate('MH', '12'), vehicleType: 'SCOOTER', category: 'VISITOR', make: 'TVS', model: 'Jupiter', color: 'Black', ownerName: 'Caregiver (daily visits)', flatId: orderedFlats[11] }, office)
  const paidParker = addVehicle(G, { registrationNumber: plate('MH', '12'), vehicleType: 'CAR', category: 'PAID', make: 'Hyundai', model: 'Verna', color: 'Grey', ownerName: 'Monthly paid parker', flatId: orderedFlats[14], createdAt: iso(dayAt(40, 11)) }, office)

  // Temporary permit without a slot (guest car) + an expired one.
  addPermit({ societyId: G, type: 'TEMPORARY', holderName: 'Guest of ' + nameOfFlat(orderedFlats[5]), vehicleNumber: plate('KA', '05'), vehicleType: 'CAR', flatId: orderedFlats[5], validFrom: iso(dayAt(2, 9)), validUntil: iso(dayAt(-4, 21)), conditions: ['Park in Open parking (east) only'] })
  addPermit({ societyId: G, type: 'TEMPORARY', status: 'EXPIRED', holderName: 'Guest of ' + nameOfFlat(orderedFlats[7]), vehicleNumber: plate('GJ', '01'), vehicleType: 'CAR', flatId: orderedFlats[7], validFrom: iso(dayAt(20, 9)), validUntil: iso(dayAt(13, 21)) })

  // ---------------------------------------------------------------- resident requests
  const addRequest = (r: Partial<RequestRow> & Pick<RequestRow, 'type' | 'flatId' | 'createdAt'>) => {
    const row: RequestRow = {
      id: rnd.uuid(), societyId: G, referenceNumber: requestNumber(db, G), status: 'PENDING', vehicleId: null, vehicleNumber: null, vehicleType: null, preferredAreaId: null, rateId: null,
      parkingType: null, validFrom: null, validUntil: null, reason: null, decidedAt: null, decidedBy: null, decisionRemarks: null, slotId: null, permitId: null, allocationId: null,
      visitor: null, requestedBy: nameOfFlat(r.flatId), autoApproved: false, ...r,
    }
    state.requests.push(row)
    return row
  }
  const withVehicle = (v: VehicleRow) => ({ vehicleId: v.id, vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType })

  // Approved earlier: Neha's Swift got its slot through a request.
  const approvedAdditional = addRequest({ type: 'ADDITIONAL_SLOT', status: 'APPROVED', flatId: nehaFlat, ...withVehicle(nehaCar), preferredAreaId: b1.id, reason: 'Car moved from the old surface parking', createdAt: iso(dayAt(60, 9)), decidedAt: iso(dayAt(59, 12)), decidedBy: office, slotId: slotOfVehicle.get(nehaCar.id)?.id ?? null, permitId: permitOfVehicle.get(nehaCar.id)?.id ?? null })
  const nehaAllocation = state.allocations.find((a) => a.vehicleId === nehaCar.id)
  if (nehaAllocation) {
    nehaAllocation.requestId = approvedAdditional.id
    approvedAdditional.allocationId = nehaAllocation.id
  }
  addRequest({ type: 'ADDITIONAL_SLOT', flatId: nehaFlat, ...withVehicle(nehaNexon), preferredAreaId: b2.id, reason: 'Second car, currently parked outside the gate.', createdAt: iso(nowMs - 5 * HOUR) })
  addRequest({ type: 'TEMPORARY_PERMIT', flatId: orderedFlats[3], vehicleNumber: plate('KA', '05'), vehicleType: 'CAR', validFrom: iso(dayAt(-1, 10)), validUntil: iso(dayAt(-8, 20)), reason: 'Brother visiting from Bengaluru for a week.', createdAt: iso(nowMs - 26 * HOUR) })
  const extraCar = resident(orderedFlats[15], { vehicleType: 'CAR', createdAt: iso(dayAt(5, 10)) })
  addRequest({ type: 'PAID_PERMIT', flatId: orderedFlats[15], ...withVehicle(extraCar), rateId: resMonthly.id, preferredAreaId: paid.id, validFrom: iso(dayAt(-1, 0)), validUntil: iso(dayAt(-31, 0)), reason: 'Third car for my parents.', createdAt: iso(nowMs - 9 * HOUR) })
  addRequest({ type: 'ADDITIONAL_SLOT', status: 'REJECTED', flatId: orderedFlats[20], vehicleNumber: plate('MH', '12'), vehicleType: 'CAR', reason: 'Guest car parking', createdAt: iso(dayAt(21, 11)), decidedAt: iso(dayAt(20, 15)), decidedBy: office, decisionRemarks: 'No resident slots are free in B1; please re-apply when the Basement 2 bays open.' })
  addRequest({ type: 'TEMPORARY_PERMIT', status: 'CANCELLED', flatId: orderedFlats[12], vehicleNumber: plate('MH', '04'), vehicleType: 'CAR', validFrom: iso(dayAt(8, 10)), validUntil: iso(dayAt(5, 10)), reason: 'Car of a relative', createdAt: iso(dayAt(10, 18)) })
  addRequest({ type: 'TEMPORARY_PERMIT', status: 'EXPIRED', flatId: orderedFlats[19], vehicleNumber: plate('MH', '43'), vehicleType: 'BIKE', validFrom: iso(dayAt(25, 10)), validUntil: iso(dayAt(23, 10)), reason: 'Delivery bike of a family member', createdAt: iso(dayAt(27, 9)) })

  // Approved paid monthly permit (paid by bank transfer) for the monthly parker.
  const paidSlot = paidCars[9]
  const paidReq = addRequest({ type: 'PAID_PERMIT', status: 'APPROVED', flatId: paidParker.flatId!, ...withVehicle(paidParker), rateId: resMonthly.id, validFrom: iso(dayAt(12, 0)), validUntil: iso(dayAt(-18, 0)), createdAt: iso(dayAt(14, 10)), decidedAt: iso(dayAt(13, 12)), decidedBy: office, slotId: paidSlot.id })
  const paidAlloc = allocateVehicle(paidParker, paidSlot, 'PAID', 'PAID_MONTHLY', nameOfFlat(paidParker.flatId!), { validFrom: paidReq.validFrom!, validUntil: paidReq.validUntil, requestId: paidReq.id })
  Object.assign(paidReq, { permitId: paidAlloc.permit.id, allocationId: paidAlloc.allocation.id })
  slotOfVehicle.set(paidParker.id, paidSlot)
  const permitPayment = (permit: PermitRow, request: RequestRow, status: 'PAID' | 'PENDING', method: PaymentMethod, atMs: number, reference: string) => {
    const amount = calculate(resMonthly, 'INR', Date.parse(request.validFrom!), Date.parse(request.validUntil!), null, 0).total
    const p: PaymentRow = {
      id: rnd.uuid(), societyId: G, status, amountPaise: amount, currency: 'INR', method, purpose: 'PERMIT', sessionId: null, permitId: permit.id, flatId: request.flatId,
      vehicleNumber: permit.vehicleNumber, description: `Monthly permit ${permit.permitNumber}`, reference, payerName: nameOfFlat(request.flatId), createdAt: iso(atMs),
      paidAt: status === 'PAID' ? iso(atMs + HOUR) : null, refundedAt: null, recordedBy: office, confirmedBy: status === 'PAID' ? office : null, statusReason: null, receiptId: null,
      history: [{ type: 'CREATED', status: 'PENDING', amountPaise: amount, method, reference, reason: null, actor: office, at: iso(atMs) }],
    }
    if (status === 'PAID') p.history.push({ type: 'CONFIRMED', status: 'PAID', amountPaise: amount, method, reference, reason: null, actor: office, at: iso(atMs + HOUR) })
    state.payments.push(p)
    if (status === 'PAID') issueReceipt(db, p, office, iso(atMs + HOUR))
    return p
  }
  permitPayment(paidAlloc.permit, paidReq, 'PAID', 'BANK_TRANSFER', dayAt(13, 14), `NEFT${rnd.int(10000000, 99999999)}`)
  // Approved two days ago, waiting for the bank transfer to be confirmed (pending payment + pending permit).
  const waitingCar = resident(orderedFlats[22], { vehicleType: 'CAR', createdAt: iso(dayAt(6, 10)) })
  const waitingReq = addRequest({ type: 'PAID_PERMIT', status: 'APPROVED', flatId: orderedFlats[22], ...withVehicle(waitingCar), rateId: resMonthly.id, validFrom: iso(dayAt(1, 0)), validUntil: iso(dayAt(-29, 0)), createdAt: iso(dayAt(3, 10)), decidedAt: iso(dayAt(2, 12)), decidedBy: office, slotId: paidCars[8].id })
  const waiting = allocateVehicle(waitingCar, paidCars[8], 'PAID', 'PAID_MONTHLY', nameOfFlat(orderedFlats[22]), { status: 'PENDING', validFrom: waitingReq.validFrom!, validUntil: waitingReq.validUntil, requestId: waitingReq.id })
  Object.assign(waitingReq, { permitId: waiting.permit.id, allocationId: waiting.allocation.id })
  permitPayment(waiting.permit, waitingReq, 'PENDING', 'BANK_TRANSFER', dayAt(1, 16), 'NEFT awaiting credit')

  // ---------------------------------------------------------------- visitor parking requests
  const visitorRequest = (r: Partial<RequestRow> & { flatId: string; name: string; number: string; kind: VehicleType; arrival: number; hours: number; purpose: string; requestedAt: number }) => {
    const { name, number, kind, arrival, hours, purpose, requestedAt, ...rest } = r
    return addRequest({
      type: 'VISITOR_SLOT', parkingType: 'VISITOR', vehicleNumber: number, vehicleType: kind, validFrom: iso(arrival), validUntil: iso(arrival + hours * HOUR), createdAt: iso(requestedAt),
      visitor: { visitorId: null, name, mobile: `98${rnd.int(10000000, 99999999)}`, purpose, expectedArrival: iso(arrival), expectedDeparture: iso(arrival + hours * HOUR) },
      ...rest,
    })
  }
  const visitorSlotAllocation = (req: RequestRow, slot: SlotRow) => {
    const a = addAllocation({ societyId: G, slotId: slot.id, allocationType: 'VISITOR', flatId: req.flatId, validFrom: req.validFrom!, validUntil: req.validUntil, requestId: req.id })
    const p = addPermit({ societyId: G, type: 'VISITOR', holderName: req.visitor?.name ?? null, vehicleNumber: req.vehicleNumber!, vehicleType: req.vehicleType, flatId: req.flatId, slotId: slot.id, areaId: slot.areaId, allocationId: a.id, validFrom: a.validFrom, validUntil: a.validUntil })
    Object.assign(req, { slotId: slot.id, allocationId: a.id, permitId: p.id })
    return { allocation: a, permit: p }
  }
  visitorRequest({ flatId: aaravFlat, name: 'Rohit Verma', number: 'MH02AB7788', kind: 'CAR', arrival: nowMs + 2 * HOUR, hours: 4, purpose: 'Family dinner', requestedAt: nowMs - 40 * MIN })
  visitorRequest({ flatId: orderedFlats[4], name: 'Sunita Rao', number: plate('KA', '01'), kind: 'BIKE', arrival: dayAt(-1, 10), hours: 3, purpose: 'Tuition class', requestedAt: nowMs - 3 * HOUR })
  visitorRequest({ flatId: orderedFlats[9], name: 'Deepak Jain', number: plate('MH', '12'), kind: 'CAR', arrival: nowMs + 30 * MIN, hours: 3, purpose: 'Business meeting', requestedAt: nowMs - 70 * MIN })
  const upcoming = visitorRequest({ flatId: orderedFlats[10], name: 'Anil Kapoor', number: plate('MH', '14'), kind: 'CAR', arrival: dayAt(-1, 18), hours: 4, purpose: 'Birthday party', requestedAt: dayAt(1, 20), status: 'APPROVED', decidedAt: iso(nowMs - 2 * HOUR), decidedBy: office })
  visitorSlotAllocation(upcoming, visCars[2])

  // Visitors parked right now (one within its window, one overstaying), and one that left yesterday.
  const insideReq = visitorRequest({ flatId: orderedFlats[2], name: 'Meena Iyer', number: plate('MH', '12'), kind: 'CAR', arrival: nowMs - 90 * MIN, hours: 4, purpose: 'Visiting parents', requestedAt: nowMs - 6 * HOUR, status: 'APPROVED', decidedAt: iso(nowMs - 5 * HOUR), decidedBy: office })
  const insideAlloc = visitorSlotAllocation(insideReq, visCars[0])
  const overReq = visitorRequest({ flatId: orderedFlats[16], name: 'Farah Khan', number: plate('MH', '01'), kind: 'CAR', arrival: nowMs - 6 * HOUR, hours: 4, purpose: 'Doctor visit', requestedAt: dayAt(1, 19), status: 'APPROVED', decidedAt: iso(dayAt(1, 20)), decidedBy: office })
  const overAlloc = visitorSlotAllocation(overReq, visCars[1])
  const doneReq = visitorRequest({ flatId: orderedFlats[18], name: 'Gopal Das', number: plate('MH', '12'), kind: 'CAR', arrival: dayAt(1, 11), hours: 3, purpose: 'Plumbing work', requestedAt: dayAt(2, 20), status: 'APPROVED', decidedAt: iso(dayAt(2, 21)), decidedBy: office })
  const doneAlloc = visitorSlotAllocation(doneReq, visCars[3])
  doneAlloc.allocation.status = 'EXPIRED'
  doneAlloc.permit.status = 'EXPIRED'
  visitorRequest({ flatId: orderedFlats[24], name: 'Lalit Mehra', number: plate('MH', '12'), kind: 'CAR', arrival: dayAt(2, 17), hours: 3, purpose: 'Personal visit', requestedAt: dayAt(3, 10), status: 'EXPIRED' })
  visitorRequest({ flatId: orderedFlats[25], name: 'Payal Shah', number: plate('GJ', '05'), kind: 'CAR', arrival: dayAt(4, 12), hours: 2, purpose: 'Interview', requestedAt: dayAt(5, 10), status: 'EXPIRED' })
  visitorRequest({ flatId: orderedFlats[27], name: 'Irfan Qureshi', number: plate('MH', '12'), kind: 'CAR', arrival: dayAt(6, 18), hours: 5, purpose: 'Get-together', requestedAt: dayAt(7, 9), status: 'REJECTED', decidedAt: iso(dayAt(7, 12)), decidedBy: office, decisionRemarks: 'Visitor bays are booked for the society event that evening.' })

  // ---------------------------------------------------------------- sessions (gate movements)
  const residentSession = (v: VehicleRow, entry: number, exit: number | null) => {
    const g = guardFor(new Date(entry).getHours())
    const xg = exit ? guardFor(new Date(exit).getHours()) : null
    return addSession({
      societyId: G, vehicleNumber: v.registrationNumber, vehicleType: v.vehicleType, category: v.category, vehicleId: v.id, flatId: v.flatId, slotId: slotOfVehicle.get(v.id)?.id ?? null,
      permitId: permitOfVehicle.get(v.id)?.id ?? null, entryAt: iso(entry), entryGateId: g.gate, recordedBy: g.name, exitAt: exit ? iso(exit) : null, exitGateId: xg?.gate ?? null, exitRecordedBy: xg?.name ?? null,
    })
  }
  const parkable = residentCars.filter((v) => v.registrationStatus === 'APPROVED').concat(residentTwo.filter((v) => slotOfVehicle.has(v.id)))
  // Three of every four are inside right now (entered last evening, or earlier today).
  const insideNow = new Set(parkable.filter((_, i) => i % 4 !== 3).map((v) => v.id))
  // 21 days of overnight parking: in the evening, out the next morning. Vehicles inside now have no stay that
  // ends today (their current stay started last evening).
  for (let d = 21; d >= 1; d--) {
    for (const v of parkable) {
      if (!rnd.chance(0.45) || (d === 1 && insideNow.has(v.id))) continue
      const entry = dayAt(d, rnd.int(17, 22), rnd.int(0, 59))
      const exit = dayAt(d - 1, rnd.int(7, 10), rnd.int(0, 59))
      if (exit >= nowMs) continue
      residentSession(v, entry, exit)
    }
  }
  parkable.forEach((v, i) => {
    if (!insideNow.has(v.id)) return
    const entry = i % 5 === 0 ? Math.min(nowMs - 20 * MIN, dayAt(0, rnd.int(7, 12), rnd.int(0, 59))) : Math.min(nowMs - 30 * MIN, dayAt(1, rnd.int(18, 22), rnd.int(0, 59)))
    residentSession(v, entry, null)
  })
  // Society vehicles: the maintenance van is inside; the service truck comes daily.
  const [van, , truck, ambulance] = societyVehicles
  residentSession(van, nowMs - 3 * HOUR, null)
  for (let d = 14; d >= 1; d--) residentSession(truck, dayAt(d, 7, rnd.int(0, 20)), dayAt(d, 8, rnd.int(0, 40)))
  residentSession(ambulance, dayAt(9, 23, 10), dayAt(9, 23, 55))
  // Emergency override entry (unregistered ambulance), flagged and audited.
  addSession({ societyId: G, vehicleNumber: 'MH12EM0099', vehicleType: 'CAR', category: 'EMERGENCY', entryAt: iso(dayAt(4, 2, 14)), exitAt: iso(dayAt(4, 2, 58)), entryGateId: mainGate.id, recordedBy: suresh, emergencyOverride: true, overrideReason: 'Ambulance for B-1102 (medical emergency)', slotId: s04.id })

  // Visitor sessions: history + the two from approved requests + a walk-in visitor.
  for (let d = 21; d >= 1; d--) {
    for (let k = rnd.int(2, 6); k > 0; k--) {
      const entry = dayAt(d, rnd.int(10, 19), rnd.int(0, 59))
      const stay = rnd.int(40, rnd.chance(0.15) ? 420 : 240) * MIN
      const g = guardFor(new Date(entry).getHours())
      addSession({ societyId: G, vehicleNumber: randomPlate(), vehicleType: rnd.chance(0.75) ? 'CAR' : 'BIKE', category: 'VISITOR', visitorName: rnd.pick(VISITOR_NAMES), flatId: rnd.pick(orderedFlats), slotId: rnd.pick(visCars.filter((s) => s.number !== 'V-07')).id, entryAt: iso(entry), validUntil: iso(entry + 4 * HOUR), exitAt: iso(entry + stay), entryGateId: g.gate, recordedBy: g.name })
    }
  }
  const visitorFromRequest = (req: RequestRow, alloc: { permit: PermitRow }, entry: number, exit: number | null) =>
    addSession({ societyId: G, vehicleNumber: req.vehicleNumber!, vehicleType: req.vehicleType!, category: 'VISITOR', visitorName: req.visitor?.name ?? null, flatId: req.flatId, slotId: req.slotId, permitId: alloc.permit.id, entryAt: iso(entry), validUntil: req.validUntil, exitAt: exit ? iso(exit) : null, entryGateId: mainGate.id, recordedBy: ramesh, parkingRequestId: req.id })
  visitorFromRequest(insideReq, insideAlloc, nowMs - 80 * MIN, null)
  visitorFromRequest(overReq, overAlloc, nowMs - 6 * HOUR + 10 * MIN, null)
  visitorFromRequest(doneReq, doneAlloc, dayAt(1, 11, 5), dayAt(1, 13, 40))
  addSession({ societyId: G, vehicleNumber: randomPlate(), vehicleType: 'CAR', category: 'VISITOR', visitorName: 'Tara Menon', flatId: orderedFlats[13], slotId: visCars[4].id, entryAt: iso(nowMs - 50 * MIN), validUntil: iso(nowMs - 50 * MIN + gwSettings.maxVisitorParkingHours * HOUR), entryGateId: mainGate.id, recordedBy: ramesh })
  // Cancelled entry (recorded for the wrong vehicle number).
  const wrong = addSession({ societyId: G, vehicleNumber: randomPlate(), vehicleType: 'CAR', category: 'VISITOR', visitorName: 'Vinod Pillai', flatId: orderedFlats[1], slotId: visCars[5].id, entryAt: iso(dayAt(3, 15, 20)), entryGateId: mainGate.id, recordedBy: ramesh, validUntil: iso(dayAt(3, 19, 20)) })
  Object.assign(wrong, { status: 'CANCELLED', cancelledAt: iso(dayAt(3, 15, 45)), cancelReason: 'Wrong vehicle number entered at the gate; re-entered correctly.' })

  // Paid sessions with gate payments and receipts.
  const paidSession = (rate: RateRow, slot: SlotRow, entry: number, exit: number | null, type: VehicleType) => {
    const g = guardFor(new Date(entry).getHours())
    return addSession({ societyId: G, vehicleNumber: randomPlate(), vehicleType: type, category: 'PAID', rateId: rate.id, slotId: slot.id, entryAt: iso(entry), exitAt: exit ? iso(exit) : null, entryGateId: g.gate, recordedBy: g.name })
  }
  const completedPaid: SessionRow[] = []
  for (let d = 21; d >= 1; d--) {
    for (let k = rnd.int(1, 5); k > 0; k--) {
      const two = rnd.chance(0.3)
      const entry = dayAt(d, rnd.int(8, 19), rnd.int(0, 59))
      const exit = entry + rnd.int(25, 360) * MIN
      const s = paidSession(two ? pubTwo : pubCar, two ? rnd.pick(paidTwo) : rnd.pick(paidCars.slice(0, 8)), entry, exit, two ? rnd.pick(['BIKE', 'SCOOTER'] as VehicleType[]) : 'CAR')
      s.finalPaise = sessionMoney(db, s, exit)!.due
      payAtGate(s, rnd.pick(GATE_METHODS), exit - 2 * MIN, guardFor(new Date(exit).getHours()).name)
      completedPaid.push(s)
    }
  }
  // Adjustments on a few completed sessions: a refund, a failed card attempt, a waiver.
  const refundOf = completedPaid.find((s) => s.paidPaise > 6000)
  if (refundOf) {
    const p = state.payments.find((x) => x.sessionId === refundOf.id)!
    const at = Date.parse(p.paidAt!) + 26 * HOUR
    Object.assign(p, { status: 'REFUNDED', refundedAt: iso(at), statusReason: 'Charged for 3 hours instead of 1 (gate clock error).' })
    p.history.push({ type: 'REFUNDED', status: 'REFUNDED', amountPaise: p.amountPaise, method: p.method, reference: null, reason: p.statusReason, actor: office, at: iso(at) })
    refundOf.paidPaise = 0
  }
  const failedOf = completedPaid[completedPaid.length - 4]
  if (failedOf) {
    const paidRow = state.payments.find((x) => x.sessionId === failedOf.id)!
    const at = Date.parse(paidRow.createdAt) - 3 * MIN
    state.payments.push({
      id: rnd.uuid(), societyId: G, status: 'FAILED', amountPaise: paidRow.amountPaise, currency: 'INR', method: 'CARD_AT_GATE', purpose: 'SESSION', sessionId: failedOf.id, permitId: null, flatId: null, vehicleNumber: failedOf.vehicleNumber,
      description: paidRow.description, reference: null, payerName: null, createdAt: iso(at), paidAt: null, refundedAt: null, recordedBy: ramesh, confirmedBy: null, statusReason: 'Card declined by the bank.', receiptId: null,
      history: [
        { type: 'CREATED', status: 'PENDING', amountPaise: paidRow.amountPaise, method: 'CARD_AT_GATE', reference: null, reason: null, actor: ramesh, at: iso(at) },
        { type: 'FAILED', status: 'FAILED', amountPaise: paidRow.amountPaise, method: 'CARD_AT_GATE', reference: null, reason: 'Card declined by the bank.', actor: ramesh, at: iso(at + MIN) },
      ],
    })
  }
  // Active paid sessions: one long stay with charges outstanding, one recent, one two-wheeler paid at the gate.
  paidSession(pubCar, paidCars[0], nowMs - 3 * HOUR - 20 * MIN, null, 'CAR')
  paidSession(pubCar, paidCars[1], nowMs - 40 * MIN, null, 'CAR')
  const paidTwoActive = paidSession(pubTwo, paidTwo[0], nowMs - 5 * HOUR, null, 'SCOOTER')
  payAtGate(paidTwoActive, 'UPI_AT_GATE', nowMs - 20 * MIN, ramesh)
  // A visitor overstay in the paid bays, waived by the office (elderly visitor).
  const waivedSession = paidSession(pubCar, paidCars[2], dayAt(5, 10, 15), dayAt(5, 13, 40), 'CAR')
  waivedSession.finalPaise = sessionMoney(db, waivedSession)!.due
  state.payments.push({
    id: rnd.uuid(), societyId: G, status: 'WAIVED', amountPaise: waivedSession.finalPaise, currency: 'INR', method: 'WAIVER', purpose: 'SESSION', sessionId: waivedSession.id, permitId: null, flatId: null,
    vehicleNumber: waivedSession.vehicleNumber, description: `Parking session · ${waivedSession.vehicleNumber}`, reference: null, payerName: null, createdAt: iso(dayAt(5, 13, 35)), paidAt: iso(dayAt(5, 13, 38)),
    refundedAt: null, recordedBy: office, confirmedBy: office, statusReason: 'Senior citizen visiting the clinic in A-101; waived by the committee.', receiptId: null,
    history: [
      { type: 'CREATED', status: 'PENDING', amountPaise: waivedSession.finalPaise, method: null, reference: null, reason: null, actor: office, at: iso(dayAt(5, 13, 35)) },
      { type: 'WAIVED', status: 'WAIVED', amountPaise: waivedSession.finalPaise, method: 'WAIVER', reference: null, reason: 'Senior citizen visiting the clinic in A-101; waived by the committee.', actor: office, at: iso(dayAt(5, 13, 38)) },
    ],
  })

  // ================================================================ Lakeview Towers (small, paid parking off)
  const lv = db.societies.find((s) => s.code === 'LAKEVIEW')!
  const L = lv.id
  const lvOffice = userByMobile('9876500200')?.name ?? 'Lakeview Office'
  state.settings.push({ ...defaultSettings(L), visitorParkingAutoApprove: true, maxVisitorParkingHours: 4, updatedAt: iso(dayAt(60, 12)) })
  const stilt = addArea(L, { code: 'STILT', name: 'Stilt parking', level: 'G', usage: 'RESIDENT', vehicleTypes: ['BIKE', 'CAR', 'SCOOTER'], description: 'Below Tower 1 and Tower 2.', daysAgo: 100 })
  const lvSlots = addSlots(stilt, 'L-', 1, 20, 2, 'CAR')
  const lvVisitor = addArea(L, { code: 'GUEST', name: 'Guest bays', level: 'G', usage: 'VISITOR', vehicleTypes: ['CAR'], description: 'Near the North Gate.', daysAgo: 100 })
  addSlots(lvVisitor, 'G-', 1, 4, 1, 'CAR')
  const lvGate = db.gates.find((g) => g.societyId === L)
  const lvFlats = [...new Set(db.residencies.filter((r) => r.societyId === L && r.status === 'ACTIVE').map((r) => r.flatId))].slice(0, 8)
  lvFlats.forEach((flatId, i) => {
    const [make, model] = rnd.pick(CARS)
    const v = addVehicle(L, { registrationNumber: plate('KA', '03'), vehicleType: 'CAR', category: 'RESIDENT', flatId, make, model, color: rnd.pick(COLORS), registrationStatus: i === 7 ? 'PENDING' : 'APPROVED' }, lvOffice)
    if (v.registrationStatus !== 'APPROVED') return
    const { permit } = allocateVehicle(v, lvSlots[i], 'PERMANENT', 'RESIDENT', null)
    for (let d = 6; d >= 1; d--) {
      if (rnd.chance(0.5)) addSession({ societyId: L, vehicleNumber: v.registrationNumber, vehicleType: 'CAR', category: 'RESIDENT', vehicleId: v.id, flatId, slotId: lvSlots[i].id, permitId: permit.id, entryAt: iso(dayAt(d, 19, rnd.int(0, 59))), exitAt: iso(dayAt(d - 1, 8, rnd.int(0, 59))), entryGateId: lvGate?.id ?? null, recordedBy: 'Lakeview Security' })
    }
    if (i % 2 === 0) addSession({ societyId: L, vehicleNumber: v.registrationNumber, vehicleType: 'CAR', category: 'RESIDENT', vehicleId: v.id, flatId, slotId: lvSlots[i].id, permitId: permit.id, entryAt: iso(dayAt(0, 7, 30)), entryGateId: lvGate?.id ?? null, recordedBy: 'Lakeview Security' })
  })

  // ================================================================ notifications & audit for admins
  const pendingNumber = aaravScooter.registrationNumber
  const firstPendingRequest = state.requests.find((r) => r.status === 'PENDING' && r.type === 'ADDITIONAL_SLOT')
  const visitorPending = state.requests.find((r) => r.status === 'PENDING' && r.type === 'VISITOR_SLOT')
  const override = state.sessions.find((s) => s.emergencyOverride)
  for (const admin of [gwAdmin, userByMobile('9876500101')]) {
    if (!admin) continue
    const notes: [string, string, NonNullable<MockDb['notifications'][number]['referenceType']>, string | null, number, boolean][] = [
      ['Vehicle waiting for approval', `${pendingNumber} was submitted for approval.`, 'VEHICLE', aaravScooter.id, 2 * 60, false],
      ['New parking request', `A request for an additional slot was submitted for ${nehaNexon.registrationNumber}.`, 'PARKING_REQUEST', firstPendingRequest?.id ?? null, 5 * 60, false],
      ['Visitor parking request', `Visitor parking was requested for ${visitorPending?.vehicleNumber ?? 'a visitor vehicle'}.`, 'PARKING_REQUEST', visitorPending?.id ?? null, 40, false],
      ['Emergency override entry', `${override?.vehicleNumber ?? 'A vehicle'} entered under emergency override at the Main Gate.`, 'PARKING_SESSION', override?.id ?? null, 4 * 24 * 60, true],
    ]
    for (const [title, body, referenceType, referenceId, minutesAgo, read] of notes) {
      db.notifications.push({ id: rnd.uuid(), userId: admin.id, type: 'PARKING_UPDATE', title, body, createdAt: iso(nowMs - minutesAgo * MIN), read, referenceId, referenceType })
    }
  }
  db.notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const auditRow = (action: string, entityType: string, entityId: string | null, summary: string, at: number) =>
    db.audit.push({ id: rnd.uuid(), societyId: G, actorUserId: gwAdmin?.id ?? null, actorName: office, action, entityType, entityId, summary, details: null, ipAddress: '10.0.0.' + rnd.int(2, 250), occurredAt: iso(at) })
  auditRow('PARKING_SETTINGS_UPDATED', 'SOCIETY', G, 'Parking settings updated', dayAt(18, 16, 5))
  auditRow('PARKING_AREA_CREATED', 'PARKING_AREA', b1.id, 'Parking area B1 created', dayAt(150, 11))
  auditRow('PARKING_SLOTS_CREATED', 'PARKING_AREA', b1.id, '40 slots created in B1', dayAt(150, 11, 5))
  auditRow('PARKING_RATE_CREATED', 'PARKING_RATE', pubCar.id, 'Rate PUB-CAR-HR created', dayAt(120, 10))
  auditRow('VEHICLE_APPROVED', 'VEHICLE', nehaCar.id, `Vehicle ${nehaCar.registrationNumber} approved`, dayAt(59, 12))
  auditRow('PARKING_PAYMENT_WAIVED', 'PARKING_PAYMENT', null, `Charges waived for ${waivedSession.vehicleNumber}`, dayAt(5, 13, 38))
  db.audit.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))

  return state
}
