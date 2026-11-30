// Polls & events moderation against the controlled mock API (fictional data, proposed contract), not a live backend.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequirePermission } from '@/features/auth/guards'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { eventsApi, pollsApi } from './api'
import { CommunityPage } from './pages/CommunityPage'
import type { Poll } from './types'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!

beforeEach(() => {
  db = setupMockApi()
})

const renderPage = (search = '') => renderRoute([{ path: '/society/community', element: <CommunityPage /> }], `/society/community${search}`)

async function rowWith(text: string) {
  return (await screen.findByText(text, { selector: 'td *' })).closest('tr')!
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

describe('polls & events: access and states', () => {
  it('sends users without the permission to "Access denied"', async () => {
    await signInAs(DEMO.superAdmin) // no society selected → no society permissions
    renderRoute(
      [
        { element: <RequirePermission permission="COMMUNITY_VIEW" />, children: [{ path: '/society/community', element: <CommunityPage /> }] },
        { path: '/unauthorized', element: <h1>Access denied</h1> },
      ],
      '/society/community',
    )
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('shows "Access denied" when the backend refuses another society', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    renderPage('?view=ACTIVE_POLLS')
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
  })

  it('shows a loading skeleton, then an error with retry', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(pollsApi, 'list').mockReturnValue(new Promise(() => {}))
    const view = renderPage('?view=ACTIVE_POLLS')
    expect(await screen.findByLabelText('Loading')).toHaveAttribute('aria-busy', 'true')
    view.unmount()
    list.mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    renderPage('?view=ACTIVE_POLLS')
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('shows the empty state for a society without polls or events', async () => {
    await signInAs(DEMO.superAdmin)
    const silverOak = society('SILVEROAK')
    useSocietyStore.setState({ societyId: silverOak.id, societyName: silverOak.name })
    renderPage()
    expect(await screen.findByText('No polls or events yet')).toBeInTheDocument()
  })
})

describe('polls & events: list and filters', () => {
  it('combines polls and events, with votes per option and RSVP counts', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderPage()
    const poll = await rowWith('Should we install EV chargers in the basement parking?')
    expect(within(poll).getByText('Poll')).toBeInTheDocument()
    expect(within(poll).getByText('25 votes')).toBeInTheDocument()
    expect(within(poll).getByText('Yes 18 · No 4 · Need more details 3')).toBeInTheDocument()
    const event = await rowWith('Diwali celebration')
    expect(within(event).getByText('Event')).toBeInTheDocument()
    expect(within(event).getByText(/15 going/)).toBeInTheDocument()
    expect(within(event).getByText('(5 RSVPs)')).toBeInTheDocument()
    expect(screen.getByText(/combines four lists/i)).toBeInTheDocument()
  })

  it('filters by active polls, closed polls, upcoming events and past events', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderPage()
    await rowWith('Diwali celebration')
    await user.click(screen.getByRole('tab', { name: 'Active polls' }))
    expect(await rowWith('Preferred time for the monthly society meeting?')).toBeInTheDocument()
    expect(screen.queryByText('Diwali celebration')).not.toBeInTheDocument()
    expect(screen.queryByText('Repaint the clubhouse this year?')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Closed polls' }))
    expect(within(await rowWith('Allow pets in the garden area?')).getByText('Closed')).toBeInTheDocument()
    expect(await rowWith('Repaint the clubhouse this year?')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Upcoming events' }))
    expect(within(await rowWith('Cricket match: Tower A vs Tower B')).getByText('Cancelled')).toBeInTheDocument()
    expect(within(await rowWith('Kids drawing workshop')).getByText('Upcoming')).toBeInTheDocument()
    expect(screen.queryByText('Annual general meeting')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Past events' }))
    expect(within(await rowWith('Annual general meeting')).getByText('Past')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cancel event/i })).not.toBeInTheDocument()
  })

  it('opens a read-only drawer with the full results', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderPage('?view=ACTIVE_POLLS')
    await user.click(await rowWith('Should we install EV chargers in the basement parking?'))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByRole('heading', { name: 'Should we install EV chargers in the basement parking?' })).toBeInTheDocument()
    expect(within(drawer).getByText('18 · 72%')).toBeInTheDocument()
    expect(within(drawer).getByText('25 votes')).toBeInTheDocument()
    expect(within(drawer).queryByRole('button', { name: /close early|cancel/i })).not.toBeInTheDocument()
  })
})

describe('polls & events: moderation', () => {
  const QUESTION = 'Preferred time for the monthly society meeting?'

  it('closes a poll early: confirm, optimistic "Closed", kept when the server agrees', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const target = db.community.polls.find((p) => p.question === QUESTION)!
    const server = deferred<void>()
    const real = pollsApi.close
    vi.spyOn(pollsApi, 'close').mockImplementation((id) => server.promise.then(() => real(id)))
    const user = userEvent.setup()
    renderPage('?view=ACTIVE_POLLS')
    await user.click(within(await rowWith(QUESTION)).getByRole('button', { name: `Close poll early: ${QUESTION}` }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close poll' }))
    expect(within(await rowWith(QUESTION)).getByText('Closed')).toBeInTheDocument()
    server.resolve()
    expect(await screen.findByText('Poll closed')).toBeInTheDocument()
    await waitFor(() => expect(db.community.polls.find((p) => p.id === target.id)?.closedEarlyAt).not.toBeNull())
  })

  it('rolls the close back when the server refuses', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const server = deferred<Poll>()
    vi.spyOn(pollsApi, 'close').mockReturnValue(server.promise)
    const user = userEvent.setup()
    renderPage('?view=ACTIVE_POLLS')
    await user.click(within(await rowWith(QUESTION)).getByRole('button', { name: `Close poll early: ${QUESTION}` }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close poll' }))
    expect(within(await rowWith(QUESTION)).getByText('Closed')).toBeInTheDocument()
    server.reject(new ApiError({ kind: 'server', status: 500, message: 'Something went wrong on our side.' }))
    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByText(QUESTION, { selector: 'td *' }).closest('tr')!).getByText('Open')).toBeInTheDocument())
  })

  it('offers close early and cancel on phone-sized screens too', async () => {
    const width = window.innerWidth
    window.innerWidth = 375
    try {
      await signInAs(DEMO.greenwoodAdmin)
      renderPage()
      expect(await screen.findByRole('button', { name: `Close poll early: ${QUESTION}` })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cancel event: Kids drawing workshop' })).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    } finally {
      window.innerWidth = width
    }
  })

  it('cancels an event only with a reason', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const cancel = vi.spyOn(eventsApi, 'cancel')
    const user = userEvent.setup()
    renderPage('?view=UPCOMING_EVENTS')
    await user.click(within(await rowWith('Kids drawing workshop')).getByRole('button', { name: 'Cancel event: Kids drawing workshop' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Cancel event' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText(/reason/i), 'Activity room is being painted')
    await user.click(confirm)
    expect(await screen.findByText('Event cancelled')).toBeInTheDocument()
    expect(cancel).toHaveBeenCalledWith(expect.any(String), { reason: 'Activity room is being painted' })
    await waitFor(() => expect(within(screen.getByText('Kids drawing workshop', { selector: 'td *' }).closest('tr')!).getByText('Cancelled')).toBeInTheDocument())
  })
})
