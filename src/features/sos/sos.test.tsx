// SOS monitor against the controlled mock API (fictional data, proposed contract), not a live backend.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RequirePermission } from '@/features/auth/guards'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { installFakeAudio } from '@/test/fakeAudio'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { sosApi } from './api'
import { SosMonitorPage } from './pages/SosMonitorPage'
import type { EmergencyAlert } from './types'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!

let removeAudio: () => void
beforeEach(() => {
  db = setupMockApi()
  removeAudio = installFakeAudio()
})
afterEach(() => removeAudio())

const renderPage = () => renderRoute([{ path: '/society/sos', element: <SosMonitorPage /> }], '/society/sos')

/** The table row of an alert (tables and phone cards both render; the row is the one with cells). */
async function rowFor(flatLabel: string) {
  const cell = (await screen.findAllByRole('cell', { name: flatLabel }))[0]
  return cell.closest('tr')!
}

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('SOS monitor: access and states', () => {
  it('sends users without the SOS permission to "Access denied"', async () => {
    await signInAs(DEMO.superAdmin) // no society selected → no society permissions
    renderRoute(
      [
        { element: <RequirePermission permission="EMERGENCY_ALERT_VIEW" />, children: [{ path: '/society/sos', element: <SosMonitorPage /> }] },
        { path: '/unauthorized', element: <h1>Access denied</h1> },
      ],
      '/society/sos',
    )
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('shows "Access denied" when the backend refuses another society', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    renderPage()
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
  })

  it('shows a loading skeleton while the alerts are on their way', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    vi.spyOn(sosApi, 'list').mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(await screen.findByLabelText('Loading')).toHaveAttribute('aria-busy', 'true')
  })

  it('shows an error with retry when the alerts cannot be loaded', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(sosApi, 'list').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    renderPage()
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    const calls = list.mock.calls.length
    await userEvent.setup().click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(calls))
  })

  it('shows the empty state when nothing is open', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    db.sos.alerts = db.sos.alerts.filter((a) => a.societyId !== society('GREENWOOD').id)
    renderPage()
    expect(await screen.findByText('No active SOS alerts')).toBeInTheDocument()
  })
})

describe('SOS monitor: active alerts', () => {
  it('lists open alerts with flat, resident, phone, type, times, status and who acknowledged', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [raised, acknowledged] = (['RAISED', 'ACKNOWLEDGED'] as const).map((s) => (db.sos.alerts.find((a) => a.societyId === society('GREENWOOD').id && a.status === s)!))
    renderPage()
    for (const header of ['Flat', 'Resident', 'Phone', 'Alert type', 'Raised at', 'Elapsed', 'Status', 'Acknowledged by']) {
      expect(await screen.findByRole('columnheader', { name: header })).toBeInTheDocument()
    }
    const flatLabel = (id: string) => (sosApi.get(id) as Promise<EmergencyAlert>).then((a) => a.flat.label)
    const raisedRow = await rowFor(await flatLabel(raised.id))
    expect(within(raisedRow).getByText(raised.raisedByName)).toBeInTheDocument()
    expect(within(raisedRow).getByRole('link', { name: raised.raisedByMobile! })).toHaveAttribute('href', `tel:${raised.raisedByMobile}`)
    expect(within(raisedRow).getByText('Medical')).toBeInTheDocument()
    expect(within(raisedRow).getByText('Raised')).toBeInTheDocument()
    expect(within(raisedRow).getByText('Not yet')).toBeInTheDocument()
    expect(within(raisedRow).getByLabelText(/^Open for \d+:\d\d$/)).toBeInTheDocument()
    const ackRow = await rowFor(await flatLabel(acknowledged.id))
    expect(within(ackRow).getByText(acknowledged.acknowledgedByName!)).toBeInTheDocument()
    expect(within(ackRow).queryByRole('button', { name: /acknowledge/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Live · updated/)).toBeInTheDocument()
  })

  it('acknowledges optimistically and keeps the change when the server agrees', async () => {
    const admin = await signInAs(DEMO.greenwoodAdmin)
    const raised = db.sos.alerts.find((a) => a.societyId === society('GREENWOOD').id && a.status === 'RAISED')!
    const label = (await sosApi.get(raised.id)).flat.label
    const server = deferred<EmergencyAlert>()
    const real = sosApi.acknowledge
    vi.spyOn(sosApi, 'acknowledge').mockImplementation((id) => server.promise.then(() => real(id)))
    const user = userEvent.setup()
    renderPage()
    await user.click(within(await rowFor(label)).getByRole('button', { name: `Acknowledge alert from ${label}` }))
    // Before the server answers, the row already shows the admin as the one handling it.
    const row = await rowFor(label)
    expect(within(row).getByText('Acknowledged')).toBeInTheDocument()
    expect(within(row).getByText(admin.name!)).toBeInTheDocument()
    server.resolve({} as EmergencyAlert)
    expect(await screen.findByText(`Alert from ${label} acknowledged`)).toBeInTheDocument()
    await waitFor(() => expect(db.sos.alerts.find((a) => a.id === raised.id)?.status).toBe('ACKNOWLEDGED'))
  })

  it('rolls the acknowledgement back when the server refuses it', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const raised = db.sos.alerts.find((a) => a.societyId === society('GREENWOOD').id && a.status === 'RAISED')!
    const label = (await sosApi.get(raised.id)).flat.label
    const server = deferred<EmergencyAlert>()
    vi.spyOn(sosApi, 'acknowledge').mockReturnValue(server.promise)
    const user = userEvent.setup()
    renderPage()
    await user.click(within(await rowFor(label)).getByRole('button', { name: `Acknowledge alert from ${label}` }))
    expect(within(await rowFor(label)).getByText('Acknowledged')).toBeInTheDocument()
    server.reject(new ApiError({ kind: 'conflict', status: 409, code: 'ALERT_ALREADY_ACKNOWLEDGED', message: 'Ramesh already acknowledged this alert.' }))
    expect(await screen.findByText('Ramesh already acknowledged this alert.')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getAllByRole('cell', { name: label })[0].closest('tr')!).getByText('Raised')).toBeInTheDocument())
  })

  it('needs a resolution note, then removes the alert from the monitor', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const open = db.sos.alerts.find((a) => a.societyId === society('GREENWOOD').id && a.status === 'ACKNOWLEDGED')!
    const label = (await sosApi.get(open.id)).flat.label
    const user = userEvent.setup()
    renderPage()
    await user.click(within(await rowFor(label)).getByRole('button', { name: `Resolve alert from ${label}` }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Resolve alert' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/resolution note/i), 'Technician freed the resident')
    await user.click(confirm)
    await waitFor(() => expect(screen.queryAllByRole('cell', { name: label })).toHaveLength(0))
    expect(await screen.findByText(`Alert from ${label} resolved`)).toBeInTheDocument()
    expect(db.sos.alerts.find((a) => a.id === open.id)).toMatchObject({ status: 'RESOLVED', closingNote: 'Technician freed the resident' })
  })

  it('offers acknowledge and resolve on phone-sized screens too', async () => {
    const width = window.innerWidth
    window.innerWidth = 375
    try {
      await signInAs(DEMO.greenwoodAdmin)
      renderPage()
      await screen.findAllByRole('button', { name: /^Resolve alert from/ })
      const cards = screen.getAllByRole('button', { name: /^Resolve alert from/ }).map((b) => b.closest('li')!)
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(cards.every(Boolean)).toBe(true)
      expect(cards.some((c) => within(c).queryByRole('button', { name: /^Acknowledge alert from/ }))).toBe(true)
      expect(within(cards[0]).getAllByRole('link')[0].getAttribute('href')).toMatch(/^tel:/)
    } finally {
      window.innerWidth = width
    }
  })

  it('remembers the alarm sound choice', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderPage()
    const toggle = await screen.findByRole('switch', { name: 'Alarm sound' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(localStorage.getItem('sg.sos.sound')).toBe('off')
  })
})
