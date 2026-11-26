// Parking screens against the controlled mock API (fictional data). These tests check the UI and the mock contract;
// they do not prove the live Spring Boot backend behaves the same (it was not running during development).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Navigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarContent } from '@/components/layout/Sidebar'
import { SocietyDashboardPage } from '@/features/dashboard/pages/SocietyDashboardPage'
import { RequirePermission } from '@/features/auth/guards'
import { SocietyDetailPage } from '@/features/societies/pages/SocietyDetailPage'
import type { MockDb } from '@/mocks/db'
import { isOverstay } from '@/mocks/parkingModel'
import { api } from '@/services/apiClient'
import { ApiError } from '@/services/apiError'
import { authService } from '@/services/authService'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { daysAgo, toLocalDateString } from '@/utils/format'
import { permissionsFor } from '@/utils/permissions'
import { parkingApi, vehiclesApi } from './api'
import { NewAllocationDialog } from './components/AllocationDialogs'
import { BulkSlotsDialog, SlotFormDialog } from './components/InventoryDialogs'
import { PaymentStatusBadge, SessionStatusBadge } from './components/ParkingBits'
import { ManualPaymentDialog } from './components/PaymentDialogs'
import { QuotePreviewDialog, RateFormDialog } from './components/RateDialogs'
import { RegisterVehicleDialog } from './components/VehicleDialogs'
import { ParkingAreasPage, ParkingSlotsPage } from './pages/InventoryPages'
import { ParkingReportsPage } from './pages/ParkingReportsPage'
import { ParkingSettingsPage } from './pages/ParkingSettingsPage'
import { ParkingRequestDetailPage } from './pages/RequestPages'
import { VehicleMovementsPage } from './pages/SessionPages'
import { VehicleDetailPage, VehiclesPage } from './pages/VehiclesPages'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gw = () => society('GREENWOOD').id
const noop = () => {}

beforeEach(() => {
  db = setupMockApi()
})

// ================================================================ 1, 15, 16, 19 — permissions, routing, isolation, navigation

describe('permissions and routing', () => {
  it('grants parking permissions to society admins of their society only, and none to residents', async () => {
    const admin = await signInAs(DEMO.greenwoodAdmin)
    expect(permissionsFor(admin, gw()).has('PARKING_PAYMENT_MANAGE')).toBe(true)
    expect(permissionsFor(admin, society('LAKEVIEW').id).has('PARKING_VIEW')).toBe(false)
    const resident = { ...admin, roles: ['RESIDENT' as const], memberships: [{ societyId: gw(), societyName: 'Greenwood Residency', role: 'RESIDENT' as const, status: 'ACTIVE' as const }] }
    expect(permissionsFor(resident, gw()).size).toBe(0)
  })

  it('sends users without the parking permission to "Access denied"', async () => {
    await signInAs(DEMO.superAdmin) // no society selected → no society permissions
    const routes = [
      { element: <RequirePermission permission="PARKING_VIEW" />, children: [{ path: '/society/parking/overview', element: <h1>Parking overview</h1> }] },
      { path: '/unauthorized', element: <h1>Access denied</h1> },
    ]
    renderRoute(routes, '/society/parking/overview')
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('lets a society admin into the parking section', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const routes = [
      { element: <RequirePermission permission="PARKING_VIEW" />, children: [{ path: '/society/parking/overview', element: <h1>Parking overview</h1> }] },
      { path: '/unauthorized', element: <Navigate to="/nowhere" /> },
    ]
    renderRoute(routes, '/society/parking/overview')
    expect(await screen.findByRole('heading', { name: 'Parking overview' })).toBeInTheDocument()
  })

  it('shows another society’s vehicle as not found (cross-society)', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    const greenwoodVehicle = db.parking.vehicles.find((v) => v.societyId === gw())!
    renderRoute([{ path: '/society/parking/vehicles/:id', element: <VehicleDetailPage /> }], `/society/parking/vehicles/${greenwoodVehicle.id}`)
    expect(await screen.findByText('Vehicle not found.')).toBeInTheDocument()
  })

  it('refuses office payments from residents and guards (server-side rule)', async () => {
    const session = db.parking.sessions.find((s) => s.societyId === gw() && s.rateId && s.status === 'ACTIVE')!
    const paymentsBefore = db.parking.payments.length
    // The dashboard refuses to sign these users in, so only their API token is obtained here.
    for (const mobile of [DEMO.resident, '9876500001' /* guard Ramesh Yadav */]) {
      const challenge = await authService.requestOtp(mobile)
      await authService.verifyOtp({ mobile, otp: '123456', requestId: challenge.requestId })
      await expect(api.post('/parking/payments/manual', { sessionId: session.id, method: 'CASH' })).rejects.toMatchObject({ status: 403 })
    }
    expect(db.parking.payments).toHaveLength(paymentsBefore)
  })

  it('groups parking navigation under its own heading and keeps the existing items', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(<SidebarContent />)
    const group = await screen.findByRole('group', { name: 'Parking' })
    // Folded away outside the parking pages so the sidebar fits without scrolling.
    expect(within(group).queryByRole('link', { name: 'Parking overview' })).not.toBeInTheDocument()
    await userEvent.click(within(group).getByRole('button', { name: 'Parking' }))
    expect(within(group).getByRole('link', { name: 'Parking overview' })).toHaveAttribute('href', '/society/parking/overview')
    expect(within(group).getByRole('link', { name: 'Payments & receipts' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Visitors' })).toBeInTheDocument()
  })
})

// ================================================================ 20, 1 — dashboard regression, society details

describe('society dashboard and details', () => {
  it('keeps the existing dashboard cards and adds parking figures from the server', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(<SocietyDashboardPage />)
    const flats = await screen.findByRole('link', { name: /total flats/i })
    await waitFor(() => expect(flats).toHaveTextContent('168'))
    const approved = db.parking.vehicles.filter((v) => v.societyId === gw() && v.active && v.registrationStatus === 'APPROVED').length
    const vehicles = screen.getByRole('link', { name: /registered vehicles/i })
    await waitFor(() => expect(vehicles).toHaveTextContent(String(approved)))
    const slots = screen.getByRole('link', { name: /parking slots/i })
    await waitFor(() => expect(slots).toHaveTextContent(String(db.parking.slots.filter((s) => s.societyId === gw()).length)))
  })

  it('shows a super admin the parking summary of a society on the platform page', async () => {
    await signInAs(DEMO.superAdmin)
    renderRoute([{ path: '/admin/societies/:id', element: <SocietyDetailPage /> }], `/admin/societies/${gw()}`)
    expect(await screen.findByRole('heading', { name: 'Parking' })).toBeInTheDocument()
    expect(await screen.findByText('Paid parking on')).toBeInTheDocument()
  })
})

// ================================================================ 2 — society parking settings

describe('society parking settings', () => {
  it('validates and saves the settings after confirmation', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(<ParkingSettingsPage />)
    const visitor = await screen.findByRole('switch', { name: 'Visitor parking' })
    expect(visitor).toBeChecked()

    const hours = screen.getByLabelText(/maximum visitor parking/i)
    await user.clear(hours)
    await user.type(hours, '0')
    await user.click(screen.getByRole('button', { name: /save settings/i }))
    expect(await screen.findByText('At least 1 hour')).toBeInTheDocument()

    await user.clear(hours)
    await user.type(hours, '8')
    await user.click(visitor)
    await user.click(screen.getByRole('button', { name: /save settings/i }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Save settings' }))
    await waitFor(() => {
      const saved = db.parking.settings.find((s) => s.societyId === gw())!
      expect(saved.visitorParkingEnabled).toBe(false)
      expect(saved.maxVisitorParkingHours).toBe(8)
    })
  })

  it('shows online payment as unavailable', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(<ParkingSettingsPage />)
    const online = await screen.findByLabelText(/online payment — not available/i)
    expect(online).toBeDisabled()
  })
})

// ================================================================ 3, 4 — vehicles

describe('vehicles', () => {
  it('registers a society vehicle and shows server errors under the number field', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(<RegisterVehicleDialog open onOpenChange={noop} defaultCategory="SOCIETY" categories={['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY']} />)
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Register vehicle' }))
    expect(await within(dialog).findByText('Enter the vehicle number')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/vehicle number/i), 'MH 12 AB 1234')
    await user.type(within(dialog).getByLabelText(/owner \/ user/i), 'Society maintenance team')
    await user.click(within(dialog).getByRole('button', { name: 'Register vehicle' }))
    expect(await within(dialog).findByText('This vehicle number is already registered in the society.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/vehicle number/i))
    await user.type(within(dialog).getByLabelText(/vehicle number/i), 'NOT A PLATE')
    await user.click(within(dialog).getByRole('button', { name: 'Register vehicle' }))
    expect(await within(dialog).findByText(/enter a valid indian vehicle number/i)).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/vehicle number/i))
    await user.type(within(dialog).getByLabelText(/vehicle number/i), 'mh 12 zz 9001')
    await user.click(within(dialog).getByRole('button', { name: 'Register vehicle' }))
    await waitFor(() => expect(db.parking.vehicles.find((v) => v.registrationNumber === 'MH12ZZ9001')).toMatchObject({ category: 'SOCIETY', registrationStatus: 'APPROVED' }))
  })

  it('approves a pending vehicle and requires remarks to reject one', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute([{ path: '/society/parking/vehicles', element: <VehiclesPage /> }], '/society/parking/vehicles?view=pending')
    const row = (await screen.findByText('MH 12 XY 4321')).closest('tr')!
    await user.click(within(row).getByRole('button', { name: /approve/i }))
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/approval alone does not let the vehicle in/i)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Approve vehicle' }))
    await waitFor(() => expect(db.parking.vehicles.find((v) => v.registrationNumber === 'MH12XY4321')?.registrationStatus).toBe('APPROVED'))
    await waitFor(() => expect(screen.queryByText('MH 12 XY 4321')).not.toBeInTheDocument())

    const next = screen.getAllByRole('button', { name: /reject/i })[0]
    await user.click(next)
    dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Reject' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/remarks/i), 'Registration certificate unreadable')
    expect(confirm).toBeEnabled()
  })
})

// ================================================================ 5, 6 — areas and slots

describe('parking inventory', () => {
  it('creates a parking area and reports a duplicate code from the server', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(<ParkingAreasPage />)
    await screen.findByRole('link', { name: 'Basement 1' })
    await user.click(screen.getByRole('button', { name: 'Add area' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/area name/i), 'Basement 3')
    await user.type(within(dialog).getByLabelText(/^code/i), 'B1')
    await user.click(within(dialog).getByRole('button', { name: 'Add area' }))
    expect(await within(dialog).findByText('An area with this code or name already exists.')).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText(/^code/i))
    await user.type(within(dialog).getByLabelText(/^code/i), 'B3')
    await user.click(within(dialog).getByRole('button', { name: 'Add area' }))
    await waitFor(() => expect(db.parking.areas.some((a) => a.societyId === gw() && a.code === 'B3' && a.name === 'Basement 3')).toBe(true))
  })

  it('adds a slot, refuses a duplicate number, and creates slots in bulk', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const areas = await parkingApi.areas(true)
    const b1 = areas.find((a) => a.code === 'B1')!
    const view = renderRoute(<SlotFormDialog areas={areas} defaultAreaId={b1.id} open onOpenChange={noop} />)
    let dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/slot number/i), 'B1-012')
    await user.click(within(dialog).getByRole('button', { name: 'Add slot' }))
    expect(await within(dialog).findByText('Slot B1-012 already exists in this area.')).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText(/slot number/i))
    await user.type(within(dialog).getByLabelText(/slot number/i), 'B1-041')
    await user.click(within(dialog).getByRole('button', { name: 'Add slot' }))
    await waitFor(() => expect(db.parking.slots.some((s) => s.areaId === b1.id && s.number === 'B1-041')).toBe(true))
    view.unmount()

    renderRoute(<BulkSlotsDialog areas={areas} defaultAreaId={b1.id} open onOpenChange={noop} />)
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/B1-001, B1-002, …, B1-020/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Create slots' }))
    expect(await within(dialog).findByText('Slot B1-001 already exists in this area.')).toBeInTheDocument()
    const first = within(dialog).getByLabelText(/first number/i)
    const last = within(dialog).getByLabelText(/last number/i)
    await user.clear(first)
    await user.type(first, '50')
    await user.clear(last)
    await user.type(last, '54')
    await user.click(within(dialog).getByRole('button', { name: 'Create slots' }))
    await waitFor(() => expect(db.parking.slots.filter((s) => s.areaId === b1.id && /^B1-05[0-4]$/.test(s.number))).toHaveLength(5))
  })
})

// ================================================================ 7, 8 — allocation workflow and conflicts

describe('slot allocation', () => {
  async function setup() {
    await signInAs(DEMO.greenwoodAdmin)
    const nexon = db.parking.vehicles.find((v) => v.registrationNumber === 'MH14EF9012')!
    const freeSlot = (await parkingApi.slots({ areaId: db.parking.areas.find((a) => a.societyId === gw() && a.code === 'B2')!.id, size: 500 })).content.find((s) => s.status === 'AVAILABLE' && s.vehicleType === 'CAR')!
    const vehicle = await vehiclesApi.get(nexon.id)
    return { vehicle, freeSlot }
  }

  it('allocates a free slot to an approved vehicle and issues its permit', async () => {
    const { vehicle, freeSlot } = await setup()
    const user = userEvent.setup()
    renderRoute(<NewAllocationDialog open onOpenChange={noop} defaultVehicle={vehicle} defaultSlot={freeSlot} />)
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByLabelText(/^slot/i)).toHaveValue(freeSlot.id))
    await user.click(within(dialog).getByRole('button', { name: 'Allocate slot' }))
    await waitFor(() => {
      const allocation = db.parking.allocations.find((a) => a.vehicleId === vehicle.id && a.status === 'ACTIVE')
      expect(allocation?.slotId).toBe(freeSlot.id)
      expect(db.parking.permits.some((p) => p.allocationId === allocation?.id && p.type === 'RESIDENT')).toBe(true)
    })
  })

  it('shows the server conflict when the slot was taken meanwhile and asks for another slot', async () => {
    const { vehicle, freeSlot } = await setup()
    const user = userEvent.setup()
    renderRoute(<NewAllocationDialog open onOpenChange={noop} defaultVehicle={vehicle} defaultSlot={freeSlot} />)
    const dialog = await screen.findByRole('dialog')
    // Another administrator allocates the same slot before this one submits.
    db.parking.allocations.push({ id: 'other-admin', societyId: gw(), slotId: freeSlot.id, allocationType: 'TEMPORARY', status: 'ACTIVE', flatId: vehicle.flat!.id, vehicleId: null, validFrom: new Date(Date.now() - 60_000).toISOString(), validUntil: null, requestId: null, notes: null, endReason: null, createdAt: new Date().toISOString() })
    await user.click(within(dialog).getByRole('button', { name: 'Allocate slot' }))
    expect(await within(dialog).findByText(/already allocated for an overlapping period/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/list of free slots has been refreshed/i)).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/^slot/i)).toHaveValue('')
    expect(db.parking.allocations.filter((a) => a.vehicleId === vehicle.id && a.status === 'ACTIVE')).toHaveLength(0)
  })
})

// ================================================================ 9 — visitor parking review

describe('visitor parking review', () => {
  it('approves a pending visitor booking with a server-picked visitor slot', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const request = db.parking.requests.find((r) => r.societyId === gw() && r.type === 'VISITOR_SLOT' && r.status === 'PENDING' && r.visitor?.name === 'Rohit Verma')!
    renderRoute([{ path: '/society/parking/requests/:id', element: <ParkingRequestDetailPage /> }], `/society/parking/requests/${request.id}`)
    expect(await screen.findByRole('heading', { name: /visitor parking · rohit verma/i })).toBeInTheDocument()
    expect(screen.getByText(/98•••••/)).toBeInTheDocument() // visitor mobile is masked
    expect(await screen.findByText(/visitor slots free for this period/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(db.parking.requests.find((r) => r.id === request.id)?.status).toBe('APPROVED'))
    const slot = db.parking.slots.find((s) => s.id === db.parking.requests.find((r) => r.id === request.id)?.slotId)
    expect(['VISITOR', 'COMMON']).toContain(slot?.usage)
    expect(await screen.findByRole('heading', { name: 'Outcome' })).toBeInTheDocument()
  })

  it('needs remarks to reject a booking', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const request = db.parking.requests.find((r) => r.societyId === gw() && r.type === 'VISITOR_SLOT' && r.status === 'PENDING')!
    renderRoute([{ path: '/society/parking/requests/:id', element: <ParkingRequestDetailPage /> }], `/society/parking/requests/${request.id}`)
    await user.click(await screen.findByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Reject request' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/remarks/i), 'Visitor bays are full that evening')
    await user.click(confirm)
    await waitFor(() => expect(db.parking.requests.find((r) => r.id === request.id)).toMatchObject({ status: 'REJECTED', decisionRemarks: 'Visitor bays are full that evening' }))
  })
})

// ================================================================ 10 — rates and server pricing

describe('paid parking rates', () => {
  it('validates rate fields and creates a rate plan', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(<RateFormDialog open onOpenChange={noop} />)
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/^name/i), 'Evening visitor car')
    await user.type(within(dialog).getByLabelText(/^code/i), 'VIS-CAR-EVE')
    await user.selectOptions(within(dialog).getByLabelText(/billing unit/i), 'DAILY')
    await user.type(within(dialog).getByLabelText(/base rate/i), '120')
    await user.click(within(dialog).getByRole('button', { name: 'Create rate' }))
    await waitFor(() => expect(db.parking.rates.find((r) => r.code === 'VIS-CAR-EVE')).toMatchObject({ billingUnit: 'DAILY', amountPaise: 12000, taxPercent: 18 }))
  })

  it('previews a fee with the server quote (₹30/h for 2 h 5 min → ₹70.80)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const rate = (await parkingApi.rates({})).find((r) => r.code === 'PUB-CAR-HR')!
    renderRoute(<QuotePreviewDialog rate={rate} onOpenChange={noop} />)
    const dialog = await screen.findByRole('dialog')
    const arrival = within(dialog).getByLabelText(/arrival/i)
    const departure = within(dialog).getByLabelText(/departure/i)
    await user.clear(arrival)
    await user.type(arrival, '2026-11-20T10:00')
    await user.clear(departure)
    await user.type(departure, '2026-11-20T12:05')
    await user.click(within(dialog).getByRole('button', { name: /calculate/i }))
    expect(await within(dialog).findByText('2 h × ₹30.00')).toBeInTheDocument()
    expect(within(dialog).getByText('₹70.80')).toBeInTheDocument()
    expect(within(dialog).getByText('GST 18%')).toBeInTheDocument()
  })
})

// ================================================================ 11, 12 — payments

describe('payments', () => {
  it('renders payment and session statuses with the backend meaning', () => {
    renderRoute(
      <div>
        <PaymentStatusBadge status="PAID" />
        <PaymentStatusBadge status="PENDING" />
        <PaymentStatusBadge status="REFUNDED" />
        <SessionStatusBadge status="OVERSTAY" />
      </div>,
    )
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Refunded')).toBeInTheDocument()
    expect(screen.getByText('Overstay')).toBeInTheDocument()
  })

  it('records an office payment without sending an amount and gets a server receipt', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const spy = vi.spyOn(parkingApi, 'recordManualPayment')
    const session = db.parking.sessions.find((s) => s.societyId === gw() && s.rateId && s.status === 'ACTIVE' && s.paidPaise === 0)!
    renderRoute(<ManualPaymentDialog target={{ sessionId: session.id, vehicleNumber: session.vehicleNumber, label: 'Parking session' }} onOpenChange={noop} />)
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/^Computed by the server/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Record and confirm' }))
    await waitFor(() => expect(spy).toHaveBeenCalled())
    expect(spy.mock.calls[0][0]).not.toHaveProperty('amount')
    await waitFor(() => expect(db.parking.payments.find((p) => p.sessionId === session.id && p.status === 'PAID')?.receiptId).toBeTruthy())
  })
})

// ================================================================ 13 — reports

describe('parking reports', () => {
  it('requests revenue for the chosen date range', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const spy = vi.spyOn(parkingApi, 'revenueReport')
    renderRoute([{ path: '/society/parking/reports', element: <ParkingReportsPage /> }], '/society/parking/reports')
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ from: toLocalDateString(daysAgo(6)), to: toLocalDateString(new Date()) }, expect.anything()))
    await user.selectOptions(screen.getByLabelText('Date range'), '30')
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ from: toLocalDateString(daysAgo(29)), to: toLocalDateString(new Date()) }, expect.anything()))
    expect(await screen.findByRole('heading', { name: 'Monthly parking revenue' })).toBeInTheDocument()
  })
})

// ================================================================ 14 — entry / exit

describe('vehicle entry and exit', () => {
  it('lists only overstaying vehicles in the overstay view', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute([{ path: '/society/parking/sessions', element: <VehicleMovementsPage /> }], '/society/parking/sessions?view=overstay')
    const expected = db.parking.sessions.filter((s) => s.societyId === gw() && isOverstay(db, s)).length
    expect(expected).toBeGreaterThan(0)
    const table = await screen.findByRole('table', { name: 'Parking sessions' })
    await waitFor(() => expect(within(table).getAllByText('Overstay')).toHaveLength(expected))
    expect(within(table).queryByText('Exited')).not.toBeInTheDocument()
    expect(screen.getByText(/refreshes every 15 s/i)).toBeInTheDocument()
  })
})

// ================================================================ 17, 18 — failures and empty states

describe('failures and empty states', () => {
  it('shows an error with retry when the slot list cannot be loaded', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    vi.spyOn(parkingApi, 'slots').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    renderRoute(<ParkingSlotsPage />)
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('shows empty states for a society without parking data', async () => {
    await signInAs(DEMO.superAdmin)
    const silverOak = society('SILVEROAK')
    useSocietyStore.setState({ societyId: silverOak.id, societyName: silverOak.name })
    const view = renderRoute(<ParkingAreasPage />)
    expect(await screen.findByText('No parking areas yet')).toBeInTheDocument()
    view.unmount()
    renderRoute([{ path: '/society/parking/vehicles', element: <VehiclesPage /> }], '/society/parking/vehicles')
    expect(await screen.findByText('No vehicles yet')).toBeInTheDocument()
  })
})
