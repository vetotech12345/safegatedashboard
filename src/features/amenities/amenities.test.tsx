// Amenity admin pages against the controlled mock API (fictional data, proposed contract), not a live backend.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequirePermission } from '@/features/auth/guards'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { toLocalDateString } from '@/utils/format'
import { amenitiesApi } from './api'
import { AmenitiesPage } from './pages/AmenitiesPage'
import { AmenityDetailPage } from './pages/AmenityDetailPage'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const amenity = (name: string) => db.amenities.amenities.find((a) => a.societyId === society('GREENWOOD').id && a.name === name)!
const inDays = (n: number) => toLocalDateString(new Date(Date.now() + n * 86_400_000))

beforeEach(() => {
  db = setupMockApi()
})

const renderList = () => renderRoute([{ path: '/society/amenities', element: <AmenitiesPage /> }, { path: '/society/amenities/:id', element: <h1>Detail</h1> }], '/society/amenities')
const renderDetail = (id: string) => renderRoute([{ path: '/society/amenities/:id', element: <AmenityDetailPage /> }], `/society/amenities/${id}`)
const rowOf = async (name: string) => (await screen.findByRole('link', { name })).closest('tr')!

describe('amenities: access and states', () => {
  it('sends users without the permission to "Access denied"', async () => {
    await signInAs(DEMO.superAdmin)
    renderRoute(
      [
        { element: <RequirePermission permission="AMENITY_VIEW" />, children: [{ path: '/society/amenities', element: <AmenitiesPage /> }] },
        { path: '/unauthorized', element: <h1>Access denied</h1> },
      ],
      '/society/amenities',
    )
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('shows "Access denied" for another society, loading, an error, and the empty state', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    let view = renderList()
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
    view.unmount()

    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(amenitiesApi, 'list').mockReturnValue(new Promise(() => {}))
    view = renderList()
    expect(await screen.findByLabelText('Loading')).toBeInTheDocument()
    view.unmount()
    list.mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    view = renderList()
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    view.unmount()
    list.mockRestore()

    db.amenities.amenities = db.amenities.amenities.filter((a) => a.societyId !== society('GREENWOOD').id)
    renderList()
    expect(await screen.findByText('No amenities yet')).toBeInTheDocument()
  })
})

describe('amenities: list and CRUD', () => {
  it('lists hours, capacity, charge, approval and booking counts', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderList()
    const hall = await rowOf('Clubhouse hall')
    expect(within(hall).getByText(/Every day · 09:00–22:00/)).toBeInTheDocument()
    expect(within(hall).getByText(/2 h slots · book 30 days ahead/)).toBeInTheDocument()
    expect(within(hall).getByText('Exclusive')).toBeInTheDocument()
    expect(within(hall).getByText('₹1,500.00 / slot')).toBeInTheDocument()
    expect(within(hall).getByText('Needs approval')).toBeInTheDocument()
    const pool = await rowOf('Swimming pool')
    expect(within(pool).getByText(/Tue–Sun · 06:00–20:00/)).toBeInTheDocument()
    expect(within(await rowOf('Gym')).getByText('15 per slot')).toBeInTheDocument()
    expect(within(await rowOf('Party lawn')).getByText('Inactive')).toBeInTheDocument()
  })

  it('creates an amenity after client and server validation', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderList()
    await user.click(await screen.findByRole('button', { name: 'New amenity' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Add amenity' }))
    expect(await within(dialog).findByText('At least 2 characters')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/^name/i), 'gym') // taken (case-insensitive) → server 409 under the field
    await user.click(within(dialog).getByRole('button', { name: 'Add amenity' }))
    expect(await within(dialog).findByText('Another amenity already has this name.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/^name/i))
    await user.type(within(dialog).getByLabelText(/^name/i), 'Squash court')
    await user.clear(within(dialog).getByLabelText(/capacity per slot/i))
    await user.type(within(dialog).getByLabelText(/capacity per slot/i), '2')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Mon' }))
    await user.selectOptions(within(dialog).getByLabelText(/slot length/i), '45')
    await user.type(within(dialog).getByLabelText(/charge per slot/i), '200')
    await user.click(within(dialog).getByRole('switch', { name: 'Bookings need approval' }))
    expect(within(dialog).getByText(/21 slots a day/)).toBeInTheDocument() // 06:00–22:00 in 45-minute slots
    await user.click(within(dialog).getByRole('button', { name: 'Add amenity' }))
    expect(await screen.findByText('Squash court added')).toBeInTheDocument()
    expect(db.amenities.amenities.find((a) => a.name === 'Squash court')).toMatchObject({
      capacity: 2, slotMinutes: 45, chargeAmount: '200.00', requiresApproval: false, openDays: ['TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
    })
  })

  it('rejects closing hours before opening hours in the form', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderList()
    await user.click(within(await rowOf('Gym')).getByRole('button', { name: 'Edit Gym' }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText(/closes at/i))
    await user.type(within(dialog).getByLabelText(/closes at/i), '04:00')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('Must be after opening time')).toBeInTheDocument()
  })

  it('deactivates an amenity with bookings (no delete offered) and deletes one that was never booked', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderList()
    const hall = await rowOf('Clubhouse hall')
    expect(within(hall).queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
    await user.click(within(hall).getByRole('button', { name: 'Deactivate Clubhouse hall' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(/upcoming bookings stay as they are/)
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByText('Clubhouse hall deactivated')).toBeInTheDocument()
    expect(amenity('Clubhouse hall').status).toBe('INACTIVE')

    await user.click(within(await rowOf('Tennis court')).getByRole('button', { name: 'Delete Tennis court' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Tennis court' })).not.toBeInTheDocument())
  })
})

describe('amenity detail: slots and blackout dates', () => {
  it('shows the booking rules and the slots of a date with their occupancy', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderDetail(amenity('Clubhouse hall').id)
    expect(await screen.findByRole('heading', { name: 'Clubhouse hall' })).toBeInTheDocument()
    expect(screen.getByText('2 h · 6 a day')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Slots on'), { target: { value: inDays(5) } })
    await waitFor(() => expect(screen.getByText('11:00–13:00').closest('li')).toHaveTextContent('1/1 booked · 1 pending'))
    const slots = screen.getByRole('list', { name: /^Slots on/ })
    const eleven = within(slots).getByText('11:00–13:00').closest('li')!
    expect(within(eleven).getByText('Full')).toBeInTheDocument()
    expect(within(within(slots).getByText('09:00–11:00').closest('li')!).getByText('Available')).toBeInTheDocument()
  })

  it('refuses a blackout on a day with approved bookings, then adds and removes one', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    const hall = amenity('Clubhouse hall')
    renderDetail(hall.id)
    await screen.findByRole('heading', { name: 'Clubhouse hall' })
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: inDays(5) } })
    await user.type(screen.getByLabelText(/^reason/i), 'Painting')
    await user.click(screen.getByRole('button', { name: 'Close this day' }))
    expect(await screen.findByText('1 approved booking is on that day. Reject it first.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: inDays(20) } })
    await user.click(screen.getByRole('button', { name: 'Close this day' }))
    const list = await screen.findByRole('list', { name: 'Blackout dates' })
    expect(await within(list).findByText(/Painting/)).toBeInTheDocument()
    expect(amenity('Clubhouse hall').blackoutDates).toContainEqual({ date: inDays(20), reason: 'Painting' })
    await user.click(within(list).getByRole('button', { name: /^Remove blackout on/ }))
    await waitFor(() => expect(amenity('Clubhouse hall').blackoutDates).toHaveLength(0))
  })
})
