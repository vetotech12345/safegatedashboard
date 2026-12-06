// DEVELOPMENT ONLY. Fictional sample data for the mock API.
// Greenwood Residency mirrors the backend `dev` profile seed (same demo mobile numbers, towers A–C,
// 14 floors × 4 flats, Main and Service gates). Other societies exist only here.
// All people, numbers and companies are invented.

import type { TimelineEvent } from '@/types/api'
import { toLocalDateString } from '@/utils/format'
import { MOCK_DB_VERSION, type FlatRow, type GateRow, type GuardRow, type MockDb, type ResidencyRow, type UserRow } from './db'
import { emptyParkingState, seedParking } from './parkingSeed'
import { emptySosState } from './sosDb'
import { seedSos } from './sosSeed'
import { emptyCommunityState } from './communityDb'
import { seedCommunity } from './communitySeed'
import { emptyPassesState } from './passesDb'
import { seedPasses } from './passesSeed'
import { emptyAmenitiesState } from './amenitiesDb'
import { seedAmenities } from './amenitiesSeed'
import { emptyBillingState } from './billingDb'
import { seedBilling } from './billingSeed'
import { createRandom, type Random } from './prng'
import { ROLE_SEEDS } from './rbacData'

const FIRST = ['Aditya', 'Ananya', 'Arjun', 'Diya', 'Ishaan', 'Kavya', 'Meera', 'Nikhil', 'Pooja', 'Rahul', 'Riya', 'Sanjay', 'Shreya', 'Tanvi', 'Varun', 'Yash', 'Zoya', 'Harsh', 'Neel', 'Aisha', 'Kunal', 'Ritika', 'Vivek', 'Sana', 'Dev', 'Anjali', 'Rohit', 'Swati', 'Gaurav', 'Nisha']
const LAST = ['Sharma', 'Iyer', 'Nair', 'Kulkarni', 'Deshpande', 'Reddy', 'Menon', 'Joshi', 'Banerjee', 'Chopra', 'Malhotra', 'Pillai', 'Gupta', 'Kapoor', 'Mishra', 'Rao', 'Shetty', 'Bose', 'Agarwal', 'Patil']
const VISITOR_FIRST = ['Vikram', 'Amit', 'Suresh', 'Neha', 'Karan', 'Priya', 'Manish', 'Deepak', 'Sunil', 'Lata', 'Farhan', 'Rekha', 'Ajay', 'Seema', 'Prakash', 'Uma', 'Rakesh', 'Kiran', 'Mohit', 'Divya']
const PURPOSES: Record<string, string[]> = {
  GUEST: ['Family visit', 'Personal visit', 'Dinner', 'Birthday party'],
  FAMILY: ['Family visit', 'Staying for the weekend'],
  SERVICE: ['AC servicing', 'Plumbing repair', 'Internet installation', 'Pest control', 'Appliance repair'],
  DELIVERY: ['Furniture delivery', 'Gas cylinder', 'Water cans'],
  CAB: ['Cab pickup', 'Airport drop'],
  OTHER: ['Meeting', 'Property visit', 'Interview'],
}
const DELIVERY_COMPANIES: Record<string, string[]> = {
  FOOD: ['QuickBite', 'TastyGo'],
  GROCERY: ['FreshCart', 'DailyBasket'],
  COURIER: ['ParcelGo', 'SwiftPost'],
  ECOMMERCE: ['ShopKart', 'BuyMore'],
  OTHER: ['LocalMart'],
}
const VISIT_PURPOSES = ['Personal visit', 'Family visit', 'Repair / service', 'Cab pickup', 'Meeting', 'Delivery']

type Weighted<T> = [T, number][]
function weighted<T>(rnd: Random, items: Weighted<T>): T {
  const total = items.reduce((s, [, w]) => s + w, 0)
  let r = rnd.next() * total
  for (const [item, w] of items) {
    r -= w
    if (r <= 0) return item
  }
  return items[items.length - 1][0]
}

function mobile(rnd: Random) {
  return `${rnd.pick(['9', '8', '7'])}${String(rnd.int(100000000, 999999999))}`
}

function vehicle(rnd: Random) {
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ'
  return `MH${rnd.int(10, 48)}${letters[rnd.int(0, 22)]}${letters[rnd.int(0, 22)]}${rnd.int(1000, 9999)}`
}

export function createSeed(now: Date = new Date()): MockDb {
  const rnd = createRandom(20261111)
  const nowMs = now.getTime()
  const iso = (d: Date) => d.toISOString()
  const dayStart = (daysAgo: number) => {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - daysAgo)
    return d
  }
  const atTime = (daysAgo: number, hour: number, minute = 0) => {
    const d = dayStart(daysAgo)
    d.setHours(hour, minute, 0, 0)
    return d
  }
  const plusMin = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000)
  const ev = (title: string, at: Date, actor: string | null, status: string | null, description: string | null = null): TimelineEvent => ({
    title,
    at: iso(at),
    actor,
    status,
    description,
  })

  const db: MockDb = {
    version: MOCK_DB_VERSION,
    seededAt: iso(now),
    users: [],
    memberships: [],
    roles: [],
    societies: [],
    settings: [],
    towers: [],
    wings: [],
    flats: [],
    residencies: [],
    family: [],
    gates: [],
    guards: [],
    assignments: [],
    dutyLogs: [],
    visitors: [],
    deliveries: [],
    staff: [],
    attendance: [],
    complaints: [],
    notices: [],
    noticeReads: [],
    notifications: [],
    notificationPrefs: {},
    audit: [],
    platformSettings: [
      { key: 'society.default.max-invite-hours', value: '168', description: 'Default invite validity for new societies', updatedAt: iso(dayStart(200)) },
      { key: 'support.email', value: 'support@example.com', description: 'Support contact shown to society admins', updatedAt: iso(dayStart(200)) },
    ],
    sessions: [],
    otps: [],
    nextSimulationAt: nowMs + 40_000,
    complaintCounter: 1000,
    parking: emptyParkingState(nowMs),
    sos: emptySosState(),
    community: emptyCommunityState(),
    passes: emptyPassesState(),
    amenities: emptyAmenitiesState(),
    billing: emptyBillingState(),
  }

  // ------------------------------------------------------------ helpers
  const addUser = (u: Partial<UserRow> & { mobile: string; name: string | null }, createdDaysAgo = 200): UserRow => {
    const row: UserRow = {
      id: rnd.uuid(),
      countryCode: '+91',
      email: null,
      status: 'ACTIVE',
      superAdmin: false,
      profileComplete: !!u.name,
      createdAt: iso(dayStart(createdDaysAgo)),
      ...u,
    }
    db.users.push(row)
    return row
  }
  const addMembership = (userId: string, societyId: string, role: MockDb['memberships'][number]['role'], createdDaysAgo = 150) => {
    db.memberships.push({ id: rnd.uuid(), userId, societyId, role, status: 'ACTIVE', createdAt: iso(dayStart(createdDaysAgo)) })
  }
  const audit = (societyId: string | null, actor: UserRow | null, action: string, entityType: string, summary: string, at: Date) => {
    db.audit.push({
      id: rnd.uuid(),
      societyId,
      actorUserId: actor?.id ?? null,
      actorName: actor?.name ?? 'System',
      action,
      entityType,
      entityId: rnd.uuid(),
      summary,
      details: null,
      ipAddress: '10.0.0.' + rnd.int(2, 250),
      occurredAt: iso(at),
    })
  }

  // ------------------------------------------------------------ roles (V13/V14: built-in roles and templates)
  // A separate generator, so adding roles does not change any other seeded data.
  const roleRnd = createRandom(20261204)
  for (const r of ROLE_SEEDS) {
    db.roles.push({
      id: roleRnd.uuid(),
      code: r.code,
      name: r.name,
      description: r.description,
      category: r.category,
      type: r.type,
      scope: r.scope,
      societyId: null,
      system: true,
      status: 'ACTIVE',
      sortOrder: r.sortOrder,
      permissions: [...r.permissions],
      version: 0,
      createdAt: iso(dayStart(240)),
      updatedAt: null,
    })
  }

  // ------------------------------------------------------------ people (platform)
  const superAdmin = addUser({ mobile: '9876500000', name: 'Platform Admin', email: 'platform.admin@example.com', superAdmin: true }, 240)

  // ------------------------------------------------------------ societies
  interface SocietyPlan {
    code: string
    name: string
    address: string
    city: string
    state: string
    pin: string
    phone: string
    email: string
    status: 'ACTIVE' | 'INACTIVE'
    plan: 'TRIAL' | 'BASIC' | 'PREMIUM'
    createdDaysAgo: number
  }
  const plans: SocietyPlan[] = [
    { code: 'GREENWOOD', name: 'Greenwood Residency', address: '14 Baner Road', city: 'Pune', state: 'Maharashtra', pin: '411045', phone: '02024567890', email: 'office@greenwood.example.com', status: 'ACTIVE', plan: 'PREMIUM', createdDaysAgo: 210 },
    { code: 'LAKEVIEW', name: 'Lakeview Towers', address: '88 Outer Ring Road, Bellandur', city: 'Bengaluru', state: 'Karnataka', pin: '560103', phone: '08041234567', email: 'office@lakeview.example.com', status: 'ACTIVE', plan: 'BASIC', createdDaysAgo: 128 },
    { code: 'PALMGROVE', name: 'Palm Grove Apartments', address: 'Plot 7, Sector 19, Kharghar', city: 'Navi Mumbai', state: 'Maharashtra', pin: '410210', phone: '02227654321', email: 'office@palmgrove.example.com', status: 'INACTIVE', plan: 'TRIAL', createdDaysAgo: 84 },
    { code: 'RIVERSIDE', name: 'Riverside Heights', address: 'Near Riverfront, Paldi', city: 'Ahmedabad', state: 'Gujarat', pin: '380007', phone: '07926543210', email: 'office@riverside.example.com', status: 'ACTIVE', plan: 'BASIC', createdDaysAgo: 46 },
    { code: 'SILVEROAK', name: 'Silver Oak Enclave', address: 'Road No. 12, Banjara Hills', city: 'Hyderabad', state: 'Telangana', pin: '500034', phone: '04023456789', email: 'office@silveroak.example.com', status: 'ACTIVE', plan: 'TRIAL', createdDaysAgo: 9 },
  ]
  const societyIds: Record<string, string> = {}
  for (const p of plans) {
    const id = rnd.uuid()
    societyIds[p.code] = id
    const validUntil = new Date(now)
    validUntil.setDate(validUntil.getDate() + (p.plan === 'TRIAL' ? 21 : 240))
    db.societies.push({
      id,
      code: p.code,
      name: p.name,
      addressLine1: p.address,
      addressLine2: null,
      city: p.city,
      state: p.state,
      pinCode: p.pin,
      country: 'India',
      contactPhone: p.phone,
      contactEmail: p.email,
      timeZone: 'Asia/Kolkata',
      status: p.status,
      subscriptionPlan: p.plan,
      subscriptionValidUntil: toLocalDateString(validUntil),
      createdAt: iso(atTime(p.createdDaysAgo, 11, 20)),
      updatedAt: iso(atTime(Math.max(0, p.createdDaysAgo - 3), 15, 5)),
    })
    db.settings.push({
      societyId: id,
      maxInviteValidityHours: 168,
      approvalTimeoutSeconds: 180,
      pendingVisitorExpiryMinutes: 30,
      visitorRetentionDays: 365,
      visitPurposes: [...VISIT_PURPOSES],
      deliveryCompanies: ['QuickBite', 'TastyGo', 'FreshCart', 'DailyBasket', 'ParcelGo', 'ShopKart'],
      deliveryApprovalRules: { FOOD: true, GROCERY: true, COURIER: false, ECOMMERCE: false, OTHER: true },
    })
    audit(null, superAdmin, 'SOCIETY_CREATED', 'SOCIETY', `Society ${p.name} (${p.code}) created`, atTime(p.createdDaysAgo, 11, 20))
    if (p.status === 'INACTIVE') {
      audit(null, superAdmin, 'SOCIETY_STATUS_CHANGED', 'SOCIETY', `Society ${p.name} deactivated: trial ended`, atTime(20, 10, 0))
    }
  }

  // ------------------------------------------------------------ society admins
  const greenwoodAdmin = addUser({ mobile: '9876500100', name: 'Society Office', email: 'office@greenwood.example.com' }, 205)
  addMembership(greenwoodAdmin.id, societyIds.GREENWOOD, 'SOCIETY_ADMIN', 205)
  const multiAdmin = addUser({ mobile: '9876500101', name: 'Kavita Rao', email: 'kavita.rao@example.com' }, 150)
  addMembership(multiAdmin.id, societyIds.GREENWOOD, 'SOCIETY_ADMIN', 150)
  addMembership(multiAdmin.id, societyIds.LAKEVIEW, 'SOCIETY_ADMIN', 120)
  const lakeviewAdmin = addUser({ mobile: '9876500200', name: 'Lakeview Office', email: 'office@lakeview.example.com' }, 125)
  addMembership(lakeviewAdmin.id, societyIds.LAKEVIEW, 'SOCIETY_ADMIN', 125)
  const palmAdmin = addUser({ mobile: '9876500300', name: 'Sameer Khan', email: null }, 80)
  addMembership(palmAdmin.id, societyIds.PALMGROVE, 'SOCIETY_ADMIN', 80)
  const riversideAdmin = addUser({ mobile: '9876500400', name: 'Hetal Patel', email: 'hetal.patel@example.com' }, 44)
  addMembership(riversideAdmin.id, societyIds.RIVERSIDE, 'SOCIETY_ADMIN', 44)
  for (const [code, admin] of [['GREENWOOD', greenwoodAdmin], ['LAKEVIEW', lakeviewAdmin], ['PALMGROVE', palmAdmin], ['RIVERSIDE', riversideAdmin]] as const) {
    const s = plans.find((p) => p.code === code)!
    audit(null, superAdmin, 'SOCIETY_ADMIN_ADDED', 'USER', `${admin.name} made administrator of ${s.name}`, atTime(s.createdDaysAgo - 1, 12, 0))
  }

  // ------------------------------------------------------------ structure
  const flatsBy: Record<string, FlatRow[]> = {}
  const gatesBy: Record<string, GateRow[]> = {}
  const addStructure = (
    code: string,
    towers: { code: string; name: string; floors: number; units: number; wings?: string[]; status?: 'ACTIVE' | 'INACTIVE' }[],
    gates: { name: string; type: GateRow['gateType']; status?: 'ACTIVE' | 'INACTIVE' }[],
    createdDaysAgo: number,
  ) => {
    const societyId = societyIds[code]
    flatsBy[code] = []
    gatesBy[code] = []
    for (const t of towers) {
      const towerId = rnd.uuid()
      db.towers.push({ id: towerId, societyId, code: t.code, name: t.name, floorCount: t.floors, status: t.status ?? 'ACTIVE', createdAt: iso(atTime(createdDaysAgo, 12, 0)) })
      const wingIds = (t.wings ?? [null]).map((w) => {
        if (!w) return null
        const id = rnd.uuid()
        db.wings.push({ id, towerId, name: w })
        return id
      })
      for (const wingId of wingIds) {
        for (let floor = 1; floor <= t.floors; floor++) {
          for (let unit = 1; unit <= t.units; unit++) {
            const flat: FlatRow = {
              id: rnd.uuid(),
              societyId,
              towerId,
              wingId,
              floorNumber: floor,
              flatNumber: `${floor * 100 + unit}`,
              flatType: unit % 2 === 0 ? '3BHK' : '2BHK',
              areaSqft: unit % 2 === 0 ? 1450 : 1080,
              status: 'ACTIVE',
              createdAt: iso(atTime(createdDaysAgo, 12, 5)),
            }
            db.flats.push(flat)
            flatsBy[code].push(flat)
          }
        }
      }
    }
    for (const g of gates) {
      const gate: GateRow = { id: rnd.uuid(), societyId, name: g.name, gateType: g.type, status: g.status ?? 'ACTIVE', createdAt: iso(atTime(createdDaysAgo, 12, 10)) }
      db.gates.push(gate)
      gatesBy[code].push(gate)
    }
  }
  addStructure('GREENWOOD', [
    { code: 'A', name: 'Tower A', floors: 14, units: 4 },
    { code: 'B', name: 'Tower B', floors: 14, units: 4 },
    { code: 'C', name: 'Tower C', floors: 14, units: 4 },
  ], [{ name: 'Main Gate', type: 'MAIN' }, { name: 'Service Gate', type: 'SERVICE' }, { name: 'Pedestrian Gate', type: 'PEDESTRIAN', status: 'INACTIVE' }], 205)
  addStructure('LAKEVIEW', [
    { code: 'T1', name: 'Tower 1', floors: 8, units: 2, wings: ['East', 'West'] },
    { code: 'T2', name: 'Tower 2', floors: 8, units: 4 },
  ], [{ name: 'North Gate', type: 'MAIN' }, { name: 'South Gate', type: 'VEHICLE' }], 125)
  addStructure('PALMGROVE', [{ code: 'P', name: 'Palm Block', floors: 6, units: 4 }], [{ name: 'Main Gate', type: 'MAIN' }], 80)
  addStructure('RIVERSIDE', [{ code: 'R', name: 'River Block', floors: 6, units: 4 }], [{ name: 'Main Gate', type: 'MAIN' }], 44)
  const flat = (code: string, tower: string, number: string) => {
    const towerIds = db.towers.filter((t) => t.societyId === societyIds[code] && t.code === tower).map((t) => t.id)
    return flatsBy[code].find((f) => towerIds.includes(f.towerId) && f.flatNumber === number)!
  }
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'FLATS_BULK_CREATED', 'TOWER', '168 flats created in towers A–C', atTime(204, 13, 0))
  audit(societyIds.LAKEVIEW, lakeviewAdmin, 'FLATS_BULK_CREATED', 'TOWER', '64 flats created in towers 1–2', atTime(124, 13, 0))

  // ------------------------------------------------------------ residents
  const residentName = (u: UserRow) => u.name ?? 'Resident'
  const addResidency = (code: string, user: UserRow, f: FlatRow, opts: Partial<ResidencyRow> & { createdDaysAgo?: number } = {}) => {
    const createdDaysAgo = opts.createdDaysAgo ?? rnd.int(30, 190)
    const row: ResidencyRow = {
      id: rnd.uuid(),
      userId: user.id,
      societyId: societyIds[code],
      flatId: f.id,
      occupancy: 'OWNER',
      status: 'ACTIVE',
      primary: true,
      startDate: toLocalDateString(dayStart(createdDaysAgo)),
      endDate: null,
      endReason: null,
      approvedAt: iso(new Date(Math.min(atTime(createdDaysAgo, 10, 30).getTime(), nowMs - 20 * 60_000))),
      createdAt: iso(new Date(Math.min(atTime(createdDaysAgo, 10, 0).getTime(), nowMs - (createdDaysAgo + 1) * 47 * 60_000))),
      ...opts,
    }
    delete (row as { createdDaysAgo?: number }).createdDaysAgo
    db.residencies.push(row)
    if (!db.memberships.some((m) => m.userId === user.id && m.societyId === row.societyId && m.role === 'RESIDENT')) {
      addMembership(user.id, row.societyId, 'RESIDENT', createdDaysAgo)
    }
    return row
  }

  // Backend dev-seed residents (same mobile numbers as the Flutter app).
  const aarav = addUser({ mobile: '9876543210', name: 'Aarav Mehta', email: 'aarav.mehta@example.com' }, 190)
  addResidency('GREENWOOD', aarav, flat('GREENWOOD', 'A', '1204'), { createdDaysAgo: 190 })
  db.family.push(
    { id: rnd.uuid(), userId: aarav.id, flatId: flat('GREENWOOD', 'A', '1204').id, name: 'Priya Mehta', relation: 'Spouse', mobile: '9876543211' },
    { id: rnd.uuid(), userId: aarav.id, flatId: flat('GREENWOOD', 'A', '1204').id, name: 'Kabir Mehta', relation: 'Son', mobile: null },
  )
  const newResident = addUser({ mobile: '9876500002', name: null }, 12)
  addResidency('GREENWOOD', newResident, flat('GREENWOOD', 'B', '402'), { occupancy: 'TENANT', createdDaysAgo: 12 })
  const neha = addUser({ mobile: '9876500004', name: 'Neha Sharma', email: 'neha.sharma@example.com' }, 170)
  addResidency('GREENWOOD', neha, flat('GREENWOOD', 'B', '703'), { createdDaysAgo: 170 })

  // ------------------------------------------------------------ staff roles (configurable roles)
  // A Treasurer (template role) and a custom role of Greenwood held by a resident. Uses roleRnd only.
  const staffRow = (userId: string, role: string, daysAgo: number) =>
    db.memberships.push({ id: roleRnd.uuid(), userId, societyId: societyIds.GREENWOOD, role, status: 'ACTIVE', createdAt: iso(dayStart(daysAgo)), assignedBy: greenwoodAdmin.id })
  const roleAudit = (action: string, entityType: string, entityId: string, summary: string, at: Date) =>
    db.audit.push({
      id: roleRnd.uuid(),
      societyId: societyIds.GREENWOOD,
      actorUserId: greenwoodAdmin.id,
      actorName: greenwoodAdmin.name,
      action,
      entityType,
      entityId,
      summary,
      details: null,
      ipAddress: '10.0.0.' + roleRnd.int(2, 250),
      occurredAt: iso(at),
    })
  const treasurer: UserRow = {
    id: roleRnd.uuid(),
    name: 'Anil Mehta',
    mobile: '9876500110',
    countryCode: '+91',
    email: 'anil.mehta@example.com',
    status: 'ACTIVE',
    superAdmin: false,
    profileComplete: true,
    createdAt: iso(dayStart(90)),
  }
  db.users.push(treasurer)
  staffRow(treasurer.id, 'TREASURER', 90)
  roleAudit('ROLE_ASSIGNED', 'USER', treasurer.id, 'Treasurer given to Anil Mehta', atTime(90, 11, 5))
  const gym = {
    id: roleRnd.uuid(),
    code: 'CR_GYMK7Q2WPA',
    name: 'Gym Committee',
    description: 'Runs the gym and clubhouse: amenities, bookings and notices',
    category: 'CUSTOM',
    type: 'ADMIN' as const,
    scope: 'SOCIETY' as const,
    societyId: societyIds.GREENWOOD,
    system: false,
    status: 'ACTIVE' as const,
    sortOrder: 1000,
    permissions: ['SOCIETY_VIEW', 'RESIDENT_VIEW', 'AMENITY_VIEW', 'AMENITY_APPROVE', 'AMENITY_MANAGE', 'NOTICE_READ', 'NOTICE_CREATE', 'NOTICE_EDIT', 'NOTICE_DELETE', 'NOTICE_PUBLISH'],
    version: 0,
    createdAt: iso(atTime(60, 10, 0)),
    updatedAt: null,
  }
  db.roles.push(gym)
  roleAudit('ROLE_CREATED', 'ROLE', gym.id, 'Role Gym Committee created', atTime(60, 10, 0))
  staffRow(neha.id, gym.code, 58)
  roleAudit('ROLE_ASSIGNED', 'USER', neha.id, 'Gym Committee given to Neha Sharma', atTime(58, 9, 30))

  const vikas = addUser({ mobile: '9876500009', name: 'Vikas Rao', status: 'INACTIVE' }, 140)
  addResidency('GREENWOOD', vikas, flat('GREENWOOD', 'C', '302'), { occupancy: 'TENANT', createdDaysAgo: 140 })

  const usedFlats = new Set(db.residencies.map((r) => r.flatId))
  const residentsBySociety: Record<string, UserRow[]> = { GREENWOOD: [aarav, neha, vikas] }
  const randomFreeFlat = (code: string) => {
    for (let i = 0; i < 500; i++) {
      const f = rnd.pick(flatsBy[code])
      if (!usedFlats.has(f.id)) {
        usedFlats.add(f.id)
        return f
      }
    }
    return flatsBy[code][0]
  }
  const seedResidents = (code: string, count: number) => {
    residentsBySociety[code] ??= []
    for (let i = 0; i < count; i++) {
      const name = `${rnd.pick(FIRST)} ${rnd.pick(LAST)}`
      const u = addUser({ mobile: mobile(rnd), name, email: rnd.chance(0.6) ? `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com` : null }, rnd.int(20, 190))
      const f = randomFreeFlat(code)
      addResidency(code, u, f, { occupancy: rnd.chance(0.3) ? 'TENANT' : 'OWNER' })
      residentsBySociety[code].push(u)
      if (rnd.chance(0.35)) {
        const coName = `${rnd.pick(FIRST)} ${name.split(' ')[1]}`
        const co = addUser({ mobile: mobile(rnd), name: coName }, rnd.int(20, 150))
        addResidency(code, co, f, { occupancy: 'OWNER', primary: false })
      }
    }
  }
  seedResidents('GREENWOOD', 34)
  seedResidents('LAKEVIEW', 14)
  seedResidents('PALMGROVE', 6)
  seedResidents('RIVERSIDE', 5)

  // Pending requests (raised by flat owners in the app), a rejection and a move-out.
  const pending = [
    { name: 'Rohan Gupta', occupancy: 'TENANT' as const, flat: flat('GREENWOOD', 'A', '803'), days: 2 },
    { name: 'Sneha Iyer', occupancy: 'OWNER' as const, flat: flat('GREENWOOD', 'B', '1102'), days: 1 },
    { name: 'Imran Shaikh', occupancy: 'TENANT' as const, flat: flat('GREENWOOD', 'C', '904'), days: 0 },
  ]
  for (const p of pending) {
    const u = addUser({ mobile: mobile(rnd), name: p.name }, p.days)
    addResidency('GREENWOOD', u, p.flat, { occupancy: p.occupancy, status: 'PENDING', primary: false, approvedAt: null, createdDaysAgo: p.days, startDate: null })
  }
  const lakePending = addUser({ mobile: mobile(rnd), name: 'Arvind Swamy' }, 1)
  addResidency('LAKEVIEW', lakePending, randomFreeFlat('LAKEVIEW'), { occupancy: 'TENANT', status: 'PENDING', primary: false, approvedAt: null, createdDaysAgo: 1, startDate: null })
  const rejected = addUser({ mobile: mobile(rnd), name: 'Manoj Tiwari' }, 8)
  addResidency('GREENWOOD', rejected, flat('GREENWOOD', 'C', '1201'), { occupancy: 'TENANT', status: 'REJECTED', primary: false, approvedAt: null, createdDaysAgo: 8, endReason: 'Owner did not confirm the tenancy' })
  const movedOut = addUser({ mobile: mobile(rnd), name: 'Farhan Ali' }, 300)
  addResidency('GREENWOOD', movedOut, flat('GREENWOOD', 'A', '301'), { occupancy: 'TENANT', status: 'ENDED', createdDaysAgo: 180, endDate: toLocalDateString(dayStart(60)), endReason: 'Lease ended' })
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'RESIDENT_ENDED', 'RESIDENT', 'Farhan Ali moved out of A-301', atTime(60, 18, 0))
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'RESIDENT_REJECTED', 'RESIDENT', 'Request for Manoj Tiwari (C-1201) rejected', atTime(7, 11, 40))
  for (let i = 0; i < 6; i++) {
    const u = rnd.pick(residentsBySociety.GREENWOOD)
    audit(societyIds.GREENWOOD, greenwoodAdmin, 'RESIDENT_CREATED', 'RESIDENT', `${u.name} added as a resident`, atTime(rnd.int(10, 120), rnd.int(9, 18), rnd.int(0, 59)))
  }

  // ------------------------------------------------------------ guards
  const guardsBy: Record<string, { guard: GuardRow; user: UserRow; gate: GateRow | null; shift: 'day' | 'night' }[]> = {}
  const addGuard = (
    code: string,
    name: string,
    mobileNo: string,
    gate: GateRow | null,
    shift: 'day' | 'night',
    opts: { onDuty?: boolean; permissions?: GuardRow['permissions']; status?: 'ACTIVE' | 'INACTIVE'; employeeCode?: string } = {},
  ) => {
    const user = addUser({ mobile: mobileNo, name }, 180)
    addMembership(user.id, societyIds[code], 'GUARD', 180)
    const guard: GuardRow = {
      id: rnd.uuid(),
      societyId: societyIds[code],
      userId: user.id,
      employeeCode: opts.employeeCode ?? `SG-${rnd.int(100, 999)}`,
      agencyName: 'SecureLine Services',
      status: opts.status ?? 'ACTIVE',
      onDuty: opts.onDuty ?? false,
      dutyChangedAt: iso(opts.onDuty ? atTime(0, shift === 'day' ? 7 : 19, 55) : atTime(0, shift === 'day' ? 6 : 8, 5)),
      permissions: opts.permissions ?? ['VISITOR_ENTRY', 'DELIVERY_ENTRY', 'STAFF_ATTENDANCE'],
      createdAt: iso(dayStart(180)),
    }
    db.guards.push(guard)
    if (gate) {
      db.assignments.push({
        id: rnd.uuid(),
        guardId: guard.id,
        gateId: gate.id,
        shiftName: shift === 'day' ? 'Day shift' : 'Night shift',
        shiftStart: shift === 'day' ? '08:00' : '20:00',
        shiftEnd: shift === 'day' ? '20:00' : '08:00',
        active: true,
        validFrom: iso(dayStart(90)),
        validUntil: null,
      })
    }
    // Duty periods for the guard-activity history.
    if (guard.status === 'ACTIVE' && gate) {
      for (let d = 13; d >= 0; d--) {
        if (d === 0 && !guard.onDuty) continue
        const start = atTime(d, shift === 'day' ? 7 : 19, 50 + rnd.int(0, 9))
        if (start.getTime() > nowMs) continue
        const end = plusMin(start, 12 * 60 + rnd.int(0, 20))
        db.dutyLogs.push({ id: rnd.uuid(), guardId: guard.id, startedAt: iso(start), endedAt: d === 0 && guard.onDuty ? null : iso(end) })
      }
    }
    guardsBy[code] ??= []
    guardsBy[code].push({ guard, user, gate, shift })
    return guard
  }
  const gw = gatesBy.GREENWOOD
  const dayHour = now.getHours() >= 8 && now.getHours() < 20
  addGuard('GREENWOOD', 'Ramesh Yadav', '9876500001', gw[0], 'day', { onDuty: dayHour, employeeCode: 'SG-101' })
  addGuard('GREENWOOD', 'Suresh Patil', '9876500003', gw[1], 'night', { onDuty: false, permissions: ['VISITOR_ENTRY', 'DELIVERY_ENTRY'], employeeCode: 'SG-102' })
  addGuard('GREENWOOD', 'Dinesh Kumar', mobile(rnd), gw[0], 'night', { onDuty: !dayHour, employeeCode: 'SG-103' })
  addGuard('GREENWOOD', 'Anil Pawar', mobile(rnd), null, 'day', { employeeCode: 'SG-104' })
  addGuard('GREENWOOD', 'Prakash Jadhav', mobile(rnd), gw[1], 'day', { status: 'INACTIVE', employeeCode: 'SG-099' })
  addGuard('LAKEVIEW', 'Mahesh Gowda', mobile(rnd), gatesBy.LAKEVIEW[0], 'day', { onDuty: dayHour, employeeCode: 'LV-11' })
  addGuard('LAKEVIEW', 'Naveen Raj', mobile(rnd), gatesBy.LAKEVIEW[1], 'night', { onDuty: !dayHour, employeeCode: 'LV-12' })
  addGuard('RIVERSIDE', 'Jignesh Solanki', mobile(rnd), gatesBy.RIVERSIDE[0], 'day', { onDuty: dayHour, employeeCode: 'RH-01' })
  addGuard('PALMGROVE', 'Ashok More', mobile(rnd), gatesBy.PALMGROVE[0], 'day', { employeeCode: 'PG-01' })
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'GUARD_ASSIGNED', 'GUARD', 'Dinesh Kumar assigned to Main Gate (Night shift)', atTime(30, 16, 15))
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'GUARD_STATUS_CHANGED', 'GUARD', 'Prakash Jadhav deactivated', atTime(21, 10, 5))
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'GUARD_CREATED', 'GUARD', 'Anil Pawar registered as a guard', atTime(3, 17, 40))

  const guardOnShift = (code: string, gateId: string | null, at: Date) => {
    const hour = at.getHours()
    const shift = hour >= 8 && hour < 20 ? 'day' : 'night'
    const list = (guardsBy[code] ?? []).filter((g) => g.guard.status === 'ACTIVE' && g.gate)
    return list.find((g) => g.gate!.id === gateId && g.shift === shift) ?? list.find((g) => g.shift === shift) ?? list[0]
  }

  // ------------------------------------------------------------ visitors
  const occupiedFlats = (code: string) => {
    const ids = new Set(db.residencies.filter((r) => r.societyId === societyIds[code] && r.status === 'ACTIVE').map((r) => r.flatId))
    return flatsBy[code].filter((f) => ids.has(f.id))
  }
  const residentOfFlat = (flatId: string) => {
    const r = db.residencies.find((x) => x.flatId === flatId && x.status === 'ACTIVE')
    const u = r ? db.users.find((x) => x.id === r.userId) : undefined
    return u ? residentName(u) : 'Resident'
  }

  const seedVisitors = (code: string, perDay: [number, number], days = 14) => {
    const flats = occupiedFlats(code)
    const gates = gatesBy[code].filter((g) => g.status === 'ACTIVE')
    if (!flats.length || !gates.length) return
    for (let d = days - 1; d >= 0; d--) {
      const weekend = [0, 6].includes(dayStart(d).getDay())
      const count = rnd.int(perDay[0], perDay[1]) + (weekend ? 3 : 0)
      for (let i = 0; i < count; i++) {
        const minuteOfDay = rnd.int(7 * 60, 21 * 60 + 30)
        let requested = atTime(d, 0, minuteOfDay)
        if (d === 0 && requested.getTime() > nowMs - 5 * 60_000) {
          // Today: keep requests in the past (spread over the elapsed part of the day).
          const elapsed = Math.max(30, (nowMs - dayStart(0).getTime()) / 60_000 - 10)
          requested = new Date(dayStart(0).getTime() + rnd.int(Math.min(7 * 60, elapsed - 20), Math.max(7 * 60, elapsed)) * 60_000)
          if (requested.getTime() > nowMs - 3 * 60_000) requested = new Date(nowMs - rnd.int(3, 90) * 60_000)
        }
        const type = weighted(rnd, [['GUEST', 35], ['FAMILY', 15], ['SERVICE', 20], ['DELIVERY', 8], ['CAB', 17], ['OTHER', 5]] as Weighted<'GUEST' | 'FAMILY' | 'SERVICE' | 'DELIVERY' | 'CAB' | 'OTHER'>)
        const f = rnd.pick(flats)
        const gate = type === 'SERVICE' && gates[1] ? gates[1] : rnd.chance(0.85) ? gates[0] : gates[gates.length - 1]
        const guard = guardOnShift(code, gate.id, requested)
        const guardName = guard?.user.name ?? 'Security'
        const resident = residentOfFlat(f.id)
        const name = `${rnd.pick(VISITOR_FIRST)} ${rnd.pick(LAST)}`
        const ageMin = (nowMs - requested.getTime()) / 60_000
        const history: TimelineEvent[] = [ev(`Request created at ${gate.name}`, requested, guardName, 'PENDING')]
        const row = {
          id: rnd.uuid(),
          societyId: societyIds[code],
          name,
          mobile: mobile(rnd),
          type,
          flatId: f.id,
          gateId: gate.id,
          purpose: rnd.pick(PURPOSES[type]),
          approvalStatus: 'PENDING' as MockDb['visitors'][number]['approvalStatus'],
          movementStatus: 'NOT_ENTERED' as MockDb['visitors'][number]['movementStatus'],
          source: 'WALK_IN' as const,
          requestedAt: iso(requested),
          decidedAt: null as string | null,
          decidedBy: null as string | null,
          rejectionReason: null as string | null,
          entryAt: null as string | null,
          exitAt: null as string | null,
          vehicleNumber: type === 'CAB' || rnd.chance(0.25) ? vehicle(rnd) : null,
          createdBy: guardName,
          createdByGuardId: guard?.guard.id ?? null,
          passCode: null,
          validFrom: null,
          validUntil: null,
          guestCount: type === 'GUEST' && rnd.chance(0.3) ? rnd.int(2, 4) : 1,
          notes: null,
          history,
        }
        const outcome = ageMin < 6 ? 'pending' : weighted(rnd, [['visit', 86], ['rejected', 8], ['cancelled', 3], ['expired', 3]] as Weighted<string>)
        if (outcome === 'pending') {
          // still waiting for the resident
        } else if (outcome === 'rejected') {
          const decided = plusMin(requested, rnd.int(1, 3))
          row.approvalStatus = 'REJECTED'
          row.decidedAt = iso(decided)
          row.decidedBy = resident
          row.rejectionReason = rnd.chance(0.6) ? rnd.pick(['Not at home', 'Not expecting anyone', 'Wrong flat']) : null
          history.push(ev('Rejected by resident', decided, resident, 'REJECTED', row.rejectionReason))
        } else if (outcome === 'cancelled') {
          row.approvalStatus = 'CANCELLED'
          history.push(ev('Cancelled at the gate', plusMin(requested, 4), guardName, 'CANCELLED', 'Visitor left before approval'))
        } else if (outcome === 'expired') {
          row.approvalStatus = 'EXPIRED'
          history.push(ev('Request expired', plusMin(requested, 30), null, 'EXPIRED', 'No response from the flat'))
        } else {
          const decided = plusMin(requested, rnd.int(1, 4))
          row.approvalStatus = 'APPROVED'
          row.decidedAt = iso(decided)
          row.decidedBy = resident
          history.push(ev('Approved by resident', decided, resident, 'APPROVED'))
          const entered = plusMin(decided, rnd.int(1, 4))
          if (entered.getTime() < nowMs) {
            row.movementStatus = 'INSIDE'
            row.entryAt = iso(entered)
            history.push(ev('Entered the premises', entered, guardName, 'CHECKED_IN'))
            const stay = type === 'CAB' ? rnd.int(3, 10) : type === 'SERVICE' ? rnd.int(30, 150) : rnd.int(40, 240)
            const exited = plusMin(entered, stay)
            const stillInside = d === 0 && rnd.chance(0.55) && ageMin < 300
            if (exited.getTime() < nowMs && !stillInside) {
              row.movementStatus = 'EXITED'
              row.exitAt = iso(exited)
              history.push(ev('Exited the premises', exited, guardOnShift(code, gate.id, exited)?.user.name ?? guardName, 'CHECKED_OUT'))
            }
          }
        }
        db.visitors.push(row)
      }
    }
    // Pre-approved invitations by residents.
    const inviters = (residentsBySociety[code] ?? []).slice(0, 6)
    for (let i = 0; i < 9 && inviters.length; i++) {
      const inviter = rnd.pick(inviters)
      const res = db.residencies.find((r) => r.userId === inviter.id && r.status === 'ACTIVE')
      if (!res) continue
      const daysAgo = rnd.int(-2, 12)
      const created = atTime(Math.max(daysAgo + 1, 0), rnd.int(8, 20), rnd.int(0, 59))
      const validFrom = atTime(daysAgo, rnd.int(10, 18), 0)
      if (daysAgo <= 0 && created.getTime() > nowMs) created.setTime(nowMs - rnd.int(30, 600) * 60_000)
      const validUntil = plusMin(validFrom, 4 * 60)
      const type = rnd.pick(['GUEST', 'FAMILY', 'SERVICE'] as const)
      const history: TimelineEvent[] = [ev('Invite created', created, inviter.name, 'PRE_APPROVED')]
      const row = {
        id: rnd.uuid(),
        societyId: societyIds[code],
        name: `${rnd.pick(VISITOR_FIRST)} ${rnd.pick(LAST)}`,
        mobile: mobile(rnd),
        type,
        flatId: res.flatId,
        gateId: null as string | null,
        purpose: rnd.pick(PURPOSES[type]),
        approvalStatus: 'APPROVED' as MockDb['visitors'][number]['approvalStatus'],
        movementStatus: 'NOT_ENTERED' as MockDb['visitors'][number]['movementStatus'],
        source: 'INVITATION' as const,
        requestedAt: iso(created),
        decidedAt: iso(created),
        decidedBy: inviter.name,
        rejectionReason: null,
        entryAt: null as string | null,
        exitAt: null as string | null,
        vehicleNumber: rnd.chance(0.3) ? vehicle(rnd) : null,
        createdBy: inviter.name,
        createdByGuardId: null,
        passCode: String(rnd.int(100000, 999999)),
        validFrom: iso(validFrom),
        validUntil: iso(validUntil),
        guestCount: rnd.int(1, 4),
        notes: null,
        history,
      }
      if (validUntil.getTime() < nowMs) {
        if (rnd.chance(0.7)) {
          const gate = gatesBy[code][0]
          const guard = guardOnShift(code, gate.id, validFrom)
          const entered = plusMin(validFrom, rnd.int(5, 60))
          row.gateId = gate.id
          row.movementStatus = 'EXITED'
          row.entryAt = iso(entered)
          row.exitAt = iso(plusMin(entered, rnd.int(60, 150)))
          history.push(ev('Invite code verified', entered, guard?.user.name ?? null, null))
          history.push(ev('Entered the premises', entered, guard?.user.name ?? null, 'CHECKED_IN'))
          history.push(ev('Exited the premises', new Date(row.exitAt), guard?.user.name ?? null, 'CHECKED_OUT'))
        } else {
          row.approvalStatus = 'EXPIRED'
          history.push(ev('Invite expired', validUntil, null, 'EXPIRED'))
        }
      }
      db.visitors.push(row)
    }
  }
  seedVisitors('GREENWOOD', [9, 15], 56)
  seedVisitors('LAKEVIEW', [4, 8], 28)
  seedVisitors('RIVERSIDE', [2, 4])

  // ------------------------------------------------------------ deliveries
  const seedDeliveries = (code: string, perDay: [number, number], days = 14) => {
    const flats = occupiedFlats(code)
    const gates = gatesBy[code].filter((g) => g.status === 'ACTIVE')
    const rules = db.settings.find((s) => s.societyId === societyIds[code])!.deliveryApprovalRules
    if (!flats.length || !gates.length) return
    for (let d = days - 1; d >= 0; d--) {
      const count = rnd.int(perDay[0], perDay[1])
      for (let i = 0; i < count; i++) {
        let requested = atTime(d, 0, rnd.int(9 * 60, 22 * 60))
        if (requested.getTime() > nowMs - 2 * 60_000) requested = new Date(nowMs - rnd.int(2, 240) * 60_000)
        if (requested.getTime() < dayStart(d).getTime()) continue
        const category = weighted(rnd, [['FOOD', 35], ['GROCERY', 20], ['COURIER', 15], ['ECOMMERCE', 25], ['OTHER', 5]] as Weighted<'FOOD' | 'GROCERY' | 'COURIER' | 'ECOMMERCE' | 'OTHER'>)
        const requiresApproval = rules[category] ?? true
        const f = rnd.pick(flats)
        const gate = rnd.chance(0.7) ? gates[gates.length > 1 ? 1 : 0] : gates[0]
        const guard = guardOnShift(code, gate.id, requested)
        const guardName = guard?.user.name ?? 'Security'
        const resident = residentOfFlat(f.id)
        const history: TimelineEvent[] = [ev(`Arrived at ${gate.name}`, requested, guardName, requiresApproval ? 'PENDING' : 'APPROVED')]
        const row: MockDb['deliveries'][number] = {
          id: rnd.uuid(),
          societyId: societyIds[code],
          category,
          company: rnd.pick(DELIVERY_COMPANIES[category]),
          agentName: rnd.pick(VISITOR_FIRST),
          agentMobile: mobile(rnd),
          flatId: f.id,
          gateId: gate.id,
          approvalStatus: requiresApproval ? 'PENDING' : 'APPROVED',
          movementStatus: 'NOT_ENTERED',
          requestedAt: iso(requested),
          requiresApproval,
          decidedAt: requiresApproval ? null : iso(requested),
          decidedBy: null,
          entryAt: null,
          exitAt: null,
          packageCount: category === 'ECOMMERCE' || category === 'COURIER' ? rnd.int(1, 3) : 1,
          notes: null,
          createdByGuardId: guard?.guard.id ?? null,
          history,
        }
        const ageMin = (nowMs - requested.getTime()) / 60_000
        if (requiresApproval && ageMin > 5) {
          const decided = plusMin(requested, rnd.int(1, 3))
          const outcome = weighted(rnd, [['approve', 84], ['reject', 6], ['gate', 10]] as Weighted<string>)
          row.decidedAt = iso(decided)
          row.decidedBy = resident
          if (outcome === 'reject') {
            row.approvalStatus = 'REJECTED'
            history.push(ev('Rejected by resident', decided, resident, 'REJECTED'))
          } else if (outcome === 'gate') {
            row.approvalStatus = 'LEFT_AT_GATE'
            history.push(ev('Resident asked to leave it at the gate', decided, resident, 'LEFT_AT_GATE'))
          } else {
            row.approvalStatus = 'APPROVED'
            history.push(ev('Approved by resident', decided, resident, 'APPROVED'))
          }
        }
        if (row.approvalStatus === 'APPROVED' && ageMin > 4) {
          const entered = plusMin(new Date(row.decidedAt ?? row.requestedAt), rnd.int(1, 3))
          row.movementStatus = 'INSIDE'
          row.entryAt = iso(entered)
          history.push(ev('Entered the premises', entered, guardName, 'ENTERED'))
          const exited = plusMin(entered, rnd.int(5, 18))
          if (exited.getTime() < nowMs && !(d === 0 && ageMin < 25 && rnd.chance(0.5))) {
            row.movementStatus = 'EXITED'
            row.exitAt = iso(exited)
            history.push(ev('Left the premises', exited, guardName, 'COMPLETED'))
          }
        }
        db.deliveries.push(row)
      }
    }
  }
  seedDeliveries('GREENWOOD', [6, 13], 30)
  seedDeliveries('LAKEVIEW', [3, 6])
  seedDeliveries('RIVERSIDE', [1, 3])

  // ------------------------------------------------------------ domestic staff
  const seedStaff = (code: string, people: [string, MockDb['staff'][number]['category']][], prefix: string) => {
    const flats = occupiedFlats(code)
    const gate = gatesBy[code][gatesBy[code].length > 1 ? 1 : 0]
    people.forEach(([name, category], i) => {
      const assigned = name === 'Sunita Devi'
        ? [flat('GREENWOOD', 'A', '1204').id, flat('GREENWOOD', 'B', '703').id]
        : name === 'Ramu Prasad'
          ? [flat('GREENWOOD', 'A', '1204').id]
          : Array.from({ length: rnd.int(1, 3) }, () => rnd.pick(flats).id).filter((v, idx, a) => a.indexOf(v) === idx)
      const staff: MockDb['staff'][number] = {
        id: rnd.uuid(),
        societyId: societyIds[code],
        name,
        mobile: mobile(rnd),
        category,
        photoUrl: null,
        passNumber: `${prefix}-S-${1021 + i}`,
        workingSince: toLocalDateString(dayStart(rnd.int(120, 1400))),
        status: name === 'Joseph Dsouza' ? 'INACTIVE' : 'ACTIVE',
        flatIds: assigned,
        createdAt: iso(dayStart(rnd.int(60, 200))),
      }
      db.staff.push(staff)
      if (staff.status !== 'ACTIVE') return
      for (let d = 13; d >= 0; d--) {
        if (rnd.chance(0.15)) continue
        const inAt = atTime(d, rnd.int(6, 9), rnd.int(0, 59))
        if (inAt.getTime() > nowMs) continue
        const guard = guardOnShift(code, gate.id, inAt)
        const outAt = plusMin(inAt, rnd.int(2, 9) * 60 + rnd.int(0, 59))
        const open = d === 0 && (outAt.getTime() > nowMs || rnd.chance(0.3))
        db.attendance.push({
          id: rnd.uuid(),
          societyId: societyIds[code],
          staffId: staff.id,
          checkInAt: iso(inAt),
          checkOutAt: open ? null : iso(outAt),
          gateId: gate.id,
          recordedBy: guard?.user.name ?? null,
          recordedByGuardId: guard?.guard.id ?? null,
          checkOutRecordedBy: open ? null : (guardOnShift(code, gate.id, outAt)?.user.name ?? null),
        })
      }
    })
  }
  seedStaff('GREENWOOD', [
    ['Sunita Devi', 'MAID'], ['Ramu Prasad', 'DRIVER'], ['Lakshmi Bai', 'COOK'], ['Geeta Kumari', 'MAID'],
    ['Raju Sahu', 'CLEANER'], ['Kamla Devi', 'MAID'], ['Mohan Lal', 'DRIVER'], ['Savita Pawar', 'COOK'],
    ['Babita Singh', 'MAID'], ['Ravi Kumar', 'CLEANER'], ['Shanti Bai', 'OTHER'], ['Joseph Dsouza', 'DRIVER'],
  ], 'GR')
  seedStaff('LAKEVIEW', [['Manjula', 'MAID'], ['Ravi Shankar', 'DRIVER'], ['Pushpa', 'COOK'], ['Kumar', 'CLEANER']], 'LV')
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'STAFF_CREATED', 'DOMESTIC_STAFF', 'Shanti Bai registered (Other)', atTime(15, 12, 30))
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'STAFF_STATUS_CHANGED', 'DOMESTIC_STAFF', 'Joseph Dsouza deactivated', atTime(11, 9, 45))

  // ------------------------------------------------------------ complaints
  const complaintSamples: [MockDb['complaints'][number]['category'], string, string][] = [
    ['LIFT', 'Lift stuck between floors 11 and 12', 'The Tower A lift stops between the 11th and 12th floor and the doors take a long time to open.'],
    ['PLUMBING', 'Water leakage in the bathroom ceiling', 'Water is dripping from the bathroom ceiling, probably from the flat above. It started yesterday evening.'],
    ['ELECTRICAL', 'Corridor lights not working on the 7th floor', 'Three corridor lights near the staircase have not worked for two days. It is very dark at night.'],
    ['SECURITY', 'Unknown car parked in a visitor slot for days', 'A grey hatchback has been parked in visitor slot V-4 for three days without a pass.'],
    ['HOUSEKEEPING', 'Garbage not collected from the B-wing floors', 'Dry waste has not been collected from the 9th floor since Monday morning.'],
    ['PARKING', 'Someone is parking in my allotted slot', 'My slot B-56 is regularly occupied by another car in the evenings.'],
    ['AMENITIES', 'Gym treadmill is out of order', 'The second treadmill in the clubhouse gym shows an error and stops after a minute.'],
    ['OTHER', 'Loud construction noise after 10 pm', 'Interior work in a nearby flat continues after 10 pm on weekdays.'],
    ['PLUMBING', 'Low water pressure in the kitchen', 'Water pressure in the kitchen tap has been very low for the past week.'],
    ['ELECTRICAL', 'Frequent power trips in common area', 'The common-area MCB on the ground floor trips several times a day.'],
    ['LIFT', 'Lift button panel not lighting up', 'The panel inside the service lift does not light up for floors 5 to 8.'],
    ['HOUSEKEEPING', 'Staircase not cleaned', 'The staircase between floors 2 and 4 has not been cleaned this week.'],
    ['SECURITY', 'Main gate boom barrier not closing', 'The vehicle boom barrier at the main gate stays open in the evenings.'],
    ['AMENITIES', 'Swimming pool water looks cloudy', 'The pool water has been cloudy since the weekend.'],
    ['PARKING', 'Two-wheeler parking blocked by cycles', 'Bicycles are kept in the two-wheeler area and block the entry.'],
    ['OTHER', 'Stray dogs near the children play area', 'A few stray dogs sit near the play area in the evenings.'],
  ]
  const seedComplaints = (code: string, count: number) => {
    const residents = db.residencies.filter((r) => r.societyId === societyIds[code] && r.status === 'ACTIVE')
    const admins = db.memberships.filter((m) => m.societyId === societyIds[code] && m.role === 'SOCIETY_ADMIN').map((m) => db.users.find((u) => u.id === m.userId)!)
    const statuses: MockDb['complaints'][number]['status'][] = ['OPEN', 'OPEN', 'OPEN', 'OPEN', 'IN_PROGRESS', 'IN_PROGRESS', 'IN_PROGRESS', 'IN_PROGRESS', 'RESOLVED', 'RESOLVED', 'RESOLVED', 'RESOLVED', 'CLOSED', 'CLOSED', 'CLOSED', 'CLOSED']
    for (let i = 0; i < count; i++) {
      const [category, title, description] = complaintSamples[(i * 5 + (code === 'GREENWOOD' ? 0 : 3)) % complaintSamples.length]
      const r = rnd.pick(residents)
      const raiser = db.users.find((u) => u.id === r.userId)!
      const status = statuses[(i * 7) % statuses.length]
      const createdDaysAgo = status === 'OPEN' ? rnd.int(0, 4) : rnd.int(3, 28)
      const created = atTime(createdDaysAgo, rnd.int(8, 21), rnd.int(0, 59))
      if (created.getTime() > nowMs) created.setTime(nowMs - rnd.int(20, 300) * 60_000)
      const admin = admins[0]
      db.complaintCounter += 1
      const row: MockDb['complaints'][number] = {
        id: rnd.uuid(),
        societyId: societyIds[code],
        ticketNumber: `CMP-${db.complaintCounter}`,
        category,
        title,
        description,
        attachments: i % 5 === 1 ? [placeholderPhoto(category)] : [],
        createdAt: iso(created),
        updatedAt: iso(created),
        status: 'OPEN',
        adminRemarks: null,
        flatId: r.flatId,
        raisedByUserId: raiser.id,
        assignedToUserId: null,
        resolvedAt: null,
        closedAt: null,
        history: [ev('Complaint raised', created, raiser.name, 'OPEN')],
        comments: [],
      }
      let t = created
      if (status !== 'OPEN') {
        t = plusMin(t, rnd.int(60, 600))
        row.status = 'IN_PROGRESS'
        row.adminRemarks = rnd.pick(['Technician assigned', 'Vendor informed, visit scheduled', 'Housekeeping supervisor informed'])
        row.assignedToUserId = admin?.id ?? null
        row.history.push(ev(`Assigned to ${admin?.name ?? 'Society Office'}`, t, admin?.name ?? null, 'OPEN'))
        row.history.push(ev('In progress', plusMin(t, 2), admin?.name ?? null, 'IN_PROGRESS', row.adminRemarks))
        row.comments.push({ id: rnd.uuid(), authorName: admin?.name ?? 'Society Office', body: 'We have informed the maintenance team. We will update you after the visit.', internal: false, createdAt: iso(plusMin(t, 3)) })
        if (rnd.chance(0.5)) row.comments.push({ id: rnd.uuid(), authorName: admin?.name ?? 'Society Office', body: 'Vendor quoted for a part replacement; approval pending with the committee.', internal: true, createdAt: iso(plusMin(t, 30)) })
      }
      if (status === 'RESOLVED' || status === 'CLOSED') {
        t = plusMin(t, rnd.int(240, 3000))
        row.status = 'RESOLVED'
        row.resolvedAt = iso(t)
        row.adminRemarks = 'Issue fixed by the maintenance team'
        row.history.push(ev('Resolved', t, admin?.name ?? null, 'RESOLVED', row.adminRemarks))
      }
      if (status === 'CLOSED') {
        t = plusMin(t, rnd.int(120, 1440))
        row.status = 'CLOSED'
        row.closedAt = iso(t)
        row.history.push(ev('Closed', t, raiser.name, 'CLOSED', 'Confirmed by resident'))
      }
      row.updatedAt = row.history[row.history.length - 1].at
      if (new Date(row.updatedAt).getTime() > nowMs) row.updatedAt = iso(now)
      db.complaints.push(row)
    }
  }
  seedComplaints('GREENWOOD', 16)
  seedComplaints('LAKEVIEW', 5)

  // ------------------------------------------------------------ notices
  const gwTowers = db.towers.filter((t) => t.societyId === societyIds.GREENWOOD)
  const addNotice = (code: string, n: Partial<MockDb['notices'][number]> & { title: string; body: string; category: MockDb['notices'][number]['category'] }, daysAgo: number) => {
    const created = new Date(Math.min(atTime(daysAgo, 10, rnd.int(0, 59)).getTime(), nowMs - (daysAgo + 1) * 35 * 60_000))
    db.notices.push({
      id: rnd.uuid(),
      societyId: societyIds[code],
      publishedAt: n.status === 'DRAFT' ? null : iso(plusMin(created, 5)),
      postedBy: 'Society Office',
      important: false,
      audienceType: 'RESIDENTS',
      towerIds: [],
      status: 'PUBLISHED',
      attachments: [],
      createdAt: iso(created),
      updatedAt: iso(plusMin(created, 5)),
      deleted: false,
      ...n,
    })
  }
  addNotice('GREENWOOD', {
    title: 'Water supply interruption on Saturday',
    body: 'Water supply will be off from 10:00 am to 2:00 pm on Saturday for overhead tank cleaning. Please store water in advance.',
    category: 'MAINTENANCE',
    important: true,
    audienceType: 'ALL',
    attachments: [{ id: rnd.uuid(), name: 'Tank cleaning schedule.pdf', url: 'https://example.com/mock/tank-cleaning-schedule.pdf', size: '182 KB' }],
  }, 2)
  addNotice('GREENWOOD', { title: 'Fire drill on 20 November', body: 'A fire drill will be conducted at 11:00 am. Residents and security staff should gather at the assembly point near the clubhouse when the alarm sounds.', category: 'SAFETY', important: true, audienceType: 'ALL' }, 1)
  addNotice('GREENWOOD', { title: 'Quarterly maintenance dues reminder', body: 'Maintenance dues for October–December are payable by the 15th. A late fee applies after the due date.', category: 'FINANCE' }, 5)
  addNotice('GREENWOOD', { title: 'Festival celebration in the clubhouse', body: 'Join us for the festival evening on Sunday from 6:00 pm with music, food stalls and games for children.', category: 'EVENT' }, 10)
  addNotice('GREENWOOD', { title: 'Lift modernisation in Tower B', body: 'The Tower B lifts will be modernised one at a time over two weeks. One lift will remain available throughout.', category: 'MAINTENANCE', status: 'DRAFT', audienceType: 'TOWERS', towerIds: gwTowers.filter((t) => t.code === 'B').map((t) => t.id) }, 0)
  addNotice('GREENWOOD', { title: 'New visitor parking rules', body: 'From next month, visitor parking will be limited to 4 hours. Longer stays need a pass from the security office.', category: 'GENERAL', status: 'DRAFT' }, 1)
  addNotice('LAKEVIEW', { title: 'Generator maintenance on Tuesday', body: 'Power backup will be unavailable between 2 pm and 4 pm on Tuesday.', category: 'MAINTENANCE', important: true }, 3)
  addNotice('LAKEVIEW', { title: 'Yoga sessions every Sunday', body: 'Free yoga sessions on the terrace every Sunday at 7 am.', category: 'EVENT' }, 8)
  const allGwResidents = db.residencies.filter((r) => r.societyId === societyIds.GREENWOOD && r.status === 'ACTIVE')
  for (const n of db.notices.filter((x) => x.status === 'PUBLISHED' && x.societyId === societyIds.GREENWOOD)) {
    for (const r of allGwResidents) if (rnd.chance(0.55)) db.noticeReads.push({ noticeId: n.id, userId: r.userId })
  }
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'NOTICE_PUBLISHED', 'NOTICE', 'Notice "Fire drill on 20 November" published', atTime(1, 10, 5))
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'NOTICE_CREATED', 'NOTICE', 'Notice "New visitor parking rules" created', atTime(1, 10, 2))
  audit(societyIds.GREENWOOD, greenwoodAdmin, 'SOCIETY_SETTINGS_UPDATED', 'SOCIETY', 'Visitor and delivery rules updated', atTime(18, 16, 0))

  // ------------------------------------------------------------ notifications for admins
  for (const admin of [greenwoodAdmin, multiAdmin]) {
    const notes: [string, string, string, MockDb['notifications'][number]['referenceType'], string | null, number][] = [
      ['GENERAL', 'New resident request', 'Imran Shaikh asked to join C-904 as a tenant', null, null, 25],
      ['GENERAL', 'New resident request', 'Sneha Iyer asked to join B-1102', null, null, 26 * 60],
      ['COMPLAINT_UPDATE', `Complaint ${db.complaints[0]?.ticketNumber ?? 'CMP-1001'} raised`, db.complaints[0]?.title ?? 'New complaint', 'COMPLAINT', db.complaints[0]?.id ?? null, 3 * 60],
      ['ANNOUNCEMENT', 'Notice published', 'Fire drill on 20 November', 'NOTICE', db.notices[1]?.id ?? null, 24 * 60 + 30],
      ['GENERAL', 'Guard without a gate', 'Anil Pawar has no gate assignment and cannot use the guard app yet', null, null, 3 * 24 * 60],
    ]
    notes.forEach(([type, title, body, referenceType, referenceId, minutesAgo], i) => {
      db.notifications.push({ id: rnd.uuid(), userId: admin.id, type, title, body, createdAt: iso(new Date(nowMs - minutesAgo * 60_000)), read: i >= 3, referenceId, referenceType })
    })
  }

  // ------------------------------------------------------------ vehicles & parking (V9)
  seedParking(db, now)
  seedSos(db, now)
  seedCommunity(db, now)
  seedPasses(db, now)
  seedAmenities(db, now)
  seedBilling(db, now)

  db.audit.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
  return db
}

/** Inline SVG "photo" so attachment previews work offline. */
function placeholderPhoto(label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#e2e8f0"/><path d="M220 270l70-90 60 70 40-45 70 65z" fill="#94a3b8"/><circle cx="420" cy="150" r="28" fill="#cbd5e1"/><text x="320" y="345" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#475569">Sample photo · ${label.toLowerCase()}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
