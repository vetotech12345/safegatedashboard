// Complaints list page against the controlled mock API (fictional data), not a live backend.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { complaintsApi } from './api'
import { ComplaintsPage } from './pages/ComplaintsPage'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!

beforeEach(() => {
  db = setupMockApi()
})

const renderPage = () => renderRoute([{ path: '/society/complaints', element: <ComplaintsPage /> }], '/society/complaints')

describe('complaints page', () => {
  it('shows a loading skeleton while the list is on its way', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    vi.spyOn(complaintsApi, 'list').mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(await screen.findByLabelText('Loading')).toHaveAttribute('aria-busy', 'true')
  })

  it('lists the society’s complaints from the backend', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const first = (await complaintsApi.list({})).content[0]
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Complaints' })).toBeInTheDocument()
    expect((await screen.findAllByText(first.title)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(first.ticketNumber).length).toBeGreaterThan(0)
  })

  it('shows the empty state when the society has no complaints', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const gw = society('GREENWOOD').id
    db.complaints = db.complaints.filter((c) => c.societyId !== gw)
    renderPage()
    expect(await screen.findByText('No complaints')).toBeInTheDocument()
  })

  it('shows an error with retry when the list cannot be loaded', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(complaintsApi, 'list').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    renderPage()
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    const calls = list.mock.calls.length
    await userEvent.setup().click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(calls))
  })

  it('shows "Access denied" when the backend refuses a society the admin does not administer', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    renderPage()
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()
  })
})
