// Page tests against the controlled mock API (not a live backend).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { ComplaintDetailPage } from '@/features/complaints/pages/ComplaintDetailPage'
import { SocietyDashboardPage } from '@/features/dashboard/pages/SocietyDashboardPage'
import { SuperAdminDashboardPage } from '@/features/dashboard/pages/SuperAdminDashboardPage'
import { GuardsPage } from '@/features/guards/pages/GuardsPage'
import { NoticeFormPage } from '@/features/notices/pages/NoticeFormPage'
import { PendingResidentsPage } from '@/features/residents/pages/ResidentsPage'
import { SocietyFormPage } from '@/features/societies/pages/SocietyFormPage'
import { ApprovalBadge, MovementBadge } from '@/features/visitors/components/VisitorBits'
import { VisitorsPage } from '@/features/visitors/pages/VisitorsPage'
import type { MockDb } from '@/mocks/db'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'

let db: MockDb
beforeEach(() => {
  db = setupMockApi()
})

describe('dashboards', () => {
  it('super admin dashboard shows platform statistics from /platform/stats', async () => {
    await signInAs(DEMO.superAdmin)
    renderRoute(<SuperAdminDashboardPage />)
    const card = await screen.findByRole('link', { name: /total societies/i })
    await waitFor(() => expect(card).toHaveTextContent(String(db.societies.length)))
    expect(screen.getByText(/platform-wide visitor, complaint and approval counts are not available/i)).toBeInTheDocument()
  })

  it('society dashboard shows society metrics from /admin/dashboard', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(<SocietyDashboardPage />)
    const flats = await screen.findByRole('link', { name: /total flats/i })
    await waitFor(() => expect(flats).toHaveTextContent('168'))
    expect(await screen.findByRole('heading', { name: 'Greenwood Residency' })).toBeInTheDocument()
  })
})

describe('society management', () => {
  const routes = [
    { path: '/admin/societies/new', element: <SocietyFormPage /> },
    { path: '/admin/societies/:id', element: <h1>Society detail</h1> },
  ]

  it('validates required fields', async () => {
    await signInAs(DEMO.superAdmin)
    const user = userEvent.setup()
    renderRoute(routes, '/admin/societies/new')
    await user.click(await screen.findByRole('button', { name: /create society/i }))
    expect(await screen.findByText('Society code is required')).toBeInTheDocument()
    expect(screen.getByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('PIN code is required')).toBeInTheDocument()
  })

  it('shows the backend error under the code field for a duplicate code, then creates', async () => {
    await signInAs(DEMO.superAdmin)
    const user = userEvent.setup()
    renderRoute(routes, '/admin/societies/new')
    await user.type(await screen.findByLabelText(/society name/i), 'Sunrise Residency')
    await user.type(screen.getByLabelText(/society code/i), 'greenwood')
    await user.type(screen.getByRole('textbox', { name: 'Address' }), '1 MG Road')
    await user.type(screen.getByLabelText(/^city/i), 'Nashik')
    await user.type(screen.getByLabelText(/^state/i), 'Maharashtra')
    await user.type(screen.getByLabelText(/pin code/i), '422001')
    await user.click(screen.getByRole('button', { name: /create society/i }))
    expect(await screen.findByText('This society code is already in use.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText(/society code/i))
    await user.type(screen.getByLabelText(/society code/i), 'SUNRISE')
    await user.click(screen.getByRole('button', { name: /create society/i }))
    expect(await screen.findByRole('heading', { name: 'Society detail' })).toBeInTheDocument()
    expect(db.societies.some((s) => s.code === 'SUNRISE')).toBe(true)
  })
})

describe('residents', () => {
  it('approves a pending resident request', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute([{ path: '/society/residents/pending', element: <PendingResidentsPage /> }], '/society/residents/pending')
    const row = (await screen.findByText('Rohan Gupta')).closest('tr')!
    await user.click(within(row).getByRole('button', { name: /approve/i }))
    await waitFor(() => expect(screen.queryByText('Rohan Gupta')).not.toBeInTheDocument())
    expect(db.residencies.find((r) => db.users.find((u) => u.id === r.userId)?.name === 'Rohan Gupta')?.status).toBe('ACTIVE')
  })
})

describe('guards', () => {
  it('flags guards without a gate and registers a new guard', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute([{ path: '/society/guards', element: <GuardsPage /> }], '/society/guards?new=1')
    expect(await screen.findByText('No gate assigned')).toBeInTheDocument()
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/full name/i), 'Vijay Shinde')
    await user.type(within(dialog).getByLabelText(/mobile number/i), '9811122233')
    await user.click(within(dialog).getByRole('button', { name: /add guard/i }))
    expect(await screen.findByText('Vijay Shinde')).toBeInTheDocument()
    expect(db.guards.length).toBeGreaterThan(9)
  })
})

describe('visitors', () => {
  it('renders approval and movement separately', async () => {
    renderRoute(
      <div>
        <ApprovalBadge visitor={{ approvalStatus: 'APPROVED', source: 'WALK_IN' }} />
        <MovementBadge visitor={{ movementStatus: 'INSIDE' }} />
        <ApprovalBadge visitor={{ approvalStatus: 'APPROVED', source: 'INVITATION' }} />
        <ApprovalBadge visitor={{ approvalStatus: 'REJECTED', source: 'WALK_IN' }} />
      </div>,
    )
    expect(await screen.findByText('Approved')).toBeInTheDocument()
    expect(screen.getByText('Inside')).toBeInTheDocument()
    expect(screen.getByText('Pre-approved')).toBeInTheDocument()
    expect(screen.getByText('Rejected')).toBeInTheDocument()
  })

  it('lists visitors currently inside with both status columns', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute([{ path: '/society/visitors', element: <VisitorsPage /> }], '/society/visitors?view=inside')
    expect(await screen.findByRole('columnheader', { name: 'Approval' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Movement' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Inside').length).toBeGreaterThan(0))
    expect(screen.queryByText('Exited')).not.toBeInTheDocument()
  })
})

describe('complaints', () => {
  it('moves an open complaint to in progress', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const greenwood = db.societies.find((s) => s.code === 'GREENWOOD')!
    const open = db.complaints.find((c) => c.societyId === greenwood.id && c.status === 'OPEN')!
    const user = userEvent.setup()
    renderRoute([{ path: '/society/complaints/:id', element: <ComplaintDetailPage /> }], `/society/complaints/${open.id}`)
    await user.click(await screen.findByRole('button', { name: 'Start work' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/remarks/i), 'Electrician assigned')
    await user.click(within(dialog).getByRole('button', { name: 'Start work' }))
    await waitFor(() => expect(db.complaints.find((c) => c.id === open.id)?.status).toBe('IN_PROGRESS'))
    expect(await screen.findByRole('button', { name: 'Mark resolved' })).toBeInTheDocument()
  })
})

describe('notices', () => {
  it('validates and publishes a notice', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(
      [
        { path: '/society/notices/new', element: <NoticeFormPage /> },
        { path: '/society/notices/:id', element: <h1>Notice detail</h1> },
      ],
      '/society/notices/new',
    )
    await user.click(await screen.findByRole('button', { name: /publish now/i }))
    expect(await screen.findByText('Title is required')).toBeInTheDocument()
    expect(screen.getByText('Message is required')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/^title/i), 'Parking area painting')
    await user.type(screen.getByLabelText(/^message/i), 'The basement parking will be repainted on Sunday.')
    await user.click(screen.getByRole('button', { name: /publish now/i }))
    expect(await screen.findByRole('heading', { name: 'Notice detail' })).toBeInTheDocument()
    expect(db.notices.find((n) => n.title === 'Parking area painting')?.status).toBe('PUBLISHED')
  })
})
