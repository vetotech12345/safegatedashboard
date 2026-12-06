// Notices list page against the controlled mock API (fictional data), not a live backend.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { noticesApi } from './api'
import { NoticesPage } from './pages/NoticesPage'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!

beforeEach(() => {
  db = setupMockApi()
})

const renderPage = () => renderRoute([{ path: '/society/notices', element: <NoticesPage /> }], '/society/notices')

describe('notices page', () => {
  it('shows a loading skeleton while the list is on its way', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    vi.spyOn(noticesApi, 'list').mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(await screen.findByLabelText('Loading')).toHaveAttribute('aria-busy', 'true')
  })

  it('lists published notices and drafts from the backend', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const first = (await noticesApi.list({ includeDrafts: true })).content[0]
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Notices' })).toBeInTheDocument()
    expect((await screen.findAllByText(first.title)).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /new notice/i }).length).toBeGreaterThan(0)
  })

  it('shows the empty state with a create action when the society has no notices', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const gw = society('GREENWOOD').id
    db.notices = db.notices.filter((n) => n.societyId !== gw)
    renderPage()
    expect(await screen.findByText('No notices yet')).toBeInTheDocument()
    expect(screen.getByText(/create a notice to inform residents/i)).toBeInTheDocument()
  })

  it('shows an error with retry when the list cannot be loaded', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(noticesApi, 'list').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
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
