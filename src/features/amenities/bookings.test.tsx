// Amenity booking queue against the controlled mock API (fictional data, proposed contract), not a live backend.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { formatDate, toLocalDateString } from '@/utils/format'
import { bookingsApi } from './api'
import { BookingsPage } from './pages/BookingsPage'

let db: MockDb
const gw = () => db.societies.find((s) => s.code === 'GREENWOOD')!.id
const amenity = (name: string) => db.amenities.amenities.find((a) => a.societyId === gw() && a.name === name)!
const inDays = (n: number) => toLocalDateString(new Date(Date.now() + n * 86_400_000))

beforeEach(() => {
  db = setupMockApi()
})

const renderPage = (search = '') => renderRoute([{ path: '/society/amenities/bookings', element: <BookingsPage /> }], `/society/amenities/bookings${search}`)

/** The two pending requests for the same exclusive Clubhouse hall slot, in queue order. */
async function contested() {
  const hall = amenity('Clubhouse hall')
  const rows = db.amenities.bookings.filter((b) => b.amenityId === hall.id && b.date === inDays(3) && b.startTime === '17:00').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const labels = await Promise.all(rows.map(async (r) => (await bookingsApi.get(r.id)).flat.label))
  return rows.map((r, i) => ({ id: r.id, approve: `Approve booking for ${labels[i]} on ${formatDate(r.date)} at 17:00`, reject: `Reject booking for ${labels[i]} on ${formatDate(r.date)} at 17:00` }))
}

describe('booking queue', () => {
  it('shows pending bookings first, with slot occupancy, and states', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderPage()
    expect(await screen.findByRole('tab', { name: 'Waiting for approval', selected: true })).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Amenity bookings' })
    await waitFor(() => expect(within(table).getAllByText('Pending').length).toBe(db.amenities.bookings.filter((b) => b.societyId === gw() && b.status === 'PENDING').length))
    expect(within(table).queryByText('Approved')).not.toBeInTheDocument()
    expect(within(table).getAllByText('₹1,500.00').length).toBeGreaterThan(0)
  })

  it('shows an error with retry when the queue cannot be loaded', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    vi.spyOn(bookingsApi, 'list').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    renderPage()
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
  })

  it('disables Approve for a slot that is already fully booked', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const hall = amenity('Clubhouse hall')
    const taken = db.amenities.bookings.find((b) => b.amenityId === hall.id && b.date === inDays(5) && b.startTime === '11:00' && b.status === 'PENDING')!
    const label = (await bookingsApi.get(taken.id)).flat.label
    renderPage()
    const button = await screen.findByRole('button', { name: `Approve booking for ${label} on ${formatDate(inDays(5))} at 11:00` })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', 'This slot is already fully booked')
    expect(within(button.closest('tr')!).getByText('1 of 1 booked')).toBeInTheDocument()
  })

  it('approves one of two requests for the same slot; the other can then no longer be approved', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [first, second] = await contested()
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('button', { name: second.approve })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: first.approve }))
    expect(await screen.findByText(/approved$/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: second.approve })).toBeDisabled())
    expect(db.amenities.bookings.find((b) => b.id === first.id)?.status).toBe('APPROVED')
  })

  it('shows the server’s SLOT_FULL refusal when another admin took the slot meanwhile', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [first, second] = await contested()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('button', { name: second.approve })
    // Another admin approves the first request after this page loaded its list.
    await bookingsApi.approve(first.id)
    await user.click(screen.getByRole('button', { name: second.approve }))
    expect(await screen.findByText('This Clubhouse hall slot is already fully booked.')).toBeInTheDocument()
    expect(db.amenities.bookings.find((b) => b.id === second.id)?.status).toBe('PENDING')
  })

  it('rejects only with a reason', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [first] = await contested()
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: first.reject }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Reject booking' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/reason/i), 'Hall needed for a society meeting')
    await user.click(confirm)
    expect(await screen.findByText('Booking rejected')).toBeInTheDocument()
    expect(db.amenities.bookings.find((b) => b.id === first.id)).toMatchObject({ status: 'REJECTED', rejectionReason: 'Hall needed for a society meeting' })
  })

  it('filters by status tab, amenity and date range on the server', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(bookingsApi, 'list')
    const pool = amenity('Swimming pool')
    renderPage(`?tab=ALL&amenityId=${pool.id}&from=${inDays(0)}&to=${inDays(7)}`)
    const table = await screen.findByRole('table', { name: 'Amenity bookings' })
    await waitFor(() => expect(within(table).getAllByText('Swimming pool').length).toBeGreaterThan(0))
    expect(within(table).queryByText('Clubhouse hall')).not.toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: undefined, amenityId: pool.id, from: inDays(0), to: inDays(7) }), expect.anything())
  })
})
