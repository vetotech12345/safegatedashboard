// Role management pages against the controlled mock API (not a live backend).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { SidebarContent } from '@/components/layout/Sidebar'
import { homePathFor } from '@/features/auth/session'
import type { MockDb } from '@/mocks/db'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { rolesApi } from './api'
import { MemberAccessPage, SocietyRoleDetailPage, SocietyRoleFormPage, SocietyRolesPage, TeamPage } from './pages'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const userBy = (mobile: string) => db.users.find((u) => u.mobile === mobile)!
const NEHA = '9876500004'

const routes = [
  { path: '/society/roles', element: <SocietyRolesPage /> },
  { path: '/society/roles/new', element: <SocietyRoleFormPage /> },
  { path: '/society/roles/:code', element: <SocietyRoleDetailPage /> },
  { path: '/society/roles/:code/edit', element: <SocietyRoleFormPage /> },
  { path: '/society/team', element: <TeamPage /> },
  { path: '/society/team/:userId', element: <MemberAccessPage /> },
  { path: '/society/audit', element: <h1>Audit log</h1> },
]

beforeEach(() => {
  db = setupMockApi()
})

describe('roles list and details', () => {
  it('lists templates and the society’s own roles, and opens a role', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(routes, '/society/roles')
    const row = (await screen.findByText('Gym Committee')).closest('tr')!
    expect(within(row).getByText('Custom')).toBeInTheDocument()
    expect(screen.getByText('Treasurer').closest('tr')).toHaveTextContent('Template')
    expect(screen.getByRole('link', { name: /create role/i })).toBeInTheDocument()
    await user.click(row)
    expect(await screen.findByRole('heading', { name: 'Gym Committee' })).toBeInTheDocument()
    expect(await screen.findByText('Neha Sharma')).toBeInTheDocument()
  })

  it('shows a template read-only and gives the role to a new person', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(routes, '/society/roles/TREASURER')
    expect(await screen.findByRole('heading', { name: 'Treasurer' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^edit/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /copy/i })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Maintenance bills & payments: Approve: granted' })).toBeInTheDocument()
    expect(await screen.findByText('Anil Mehta')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /give this role/i }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/mobile number/i), '9876500151')
    await user.type(within(dialog).getByLabelText(/full name/i), 'Ritu Desai')
    await user.click(within(dialog).getByRole('button', { name: 'Give role' }))
    expect(await screen.findByText('Ritu Desai')).toBeInTheDocument()
    const ritu = userBy('9876500151')
    expect(db.memberships.some((m) => m.userId === ritu.id && m.role === 'TREASURER' && m.status === 'ACTIVE')).toBe(true)
  })

  it('hides changes from people who may only look', async () => {
    db.memberships.push({ id: 'ro-neha', userId: userBy(NEHA).id, societyId: society('GREENWOOD').id, role: 'READ_ONLY_ADMIN', status: 'ACTIVE', createdAt: new Date().toISOString() })
    await signInAs(NEHA)
    renderRoute(routes, '/society/roles/TREASURER')
    expect(await screen.findByRole('heading', { name: 'Treasurer' })).toBeInTheDocument()
    expect(await screen.findByText('Anil Mehta')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /give this role/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /remove anil mehta/i })).not.toBeInTheDocument()
  })
})

describe('creating a role', () => {
  it('offers only the permissions the creator has, and creates the role', async () => {
    // A person whose own role may manage roles and notices, but not money.
    await signInAs(DEMO.greenwoodAdmin)
    const lead = await rolesApi.create({ name: 'Office Lead', description: null, permissions: ['SOCIETY_VIEW', 'ROLE_VIEW', 'ROLE_MANAGE', 'NOTICE_READ', 'NOTICE_CREATE'] })
    await rolesApi.assign(lead.code, { mobile: '9876500150', countryCode: '+91', name: 'Kiran Lead', email: null })
    await signInAs('9876500150')

    const user = userEvent.setup()
    renderRoute(routes, '/society/roles/new')
    expect(await screen.findByRole('checkbox', { name: 'Maintenance bills & payments: Approve' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Notices & announcements: Approve' })).toBeDisabled()
    await user.type(screen.getByLabelText(/role name/i), 'Notice Desk')
    await user.click(screen.getByRole('checkbox', { name: 'Notices & announcements: Create' }))
    expect(screen.getByRole('checkbox', { name: 'Notices & announcements: View' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Create role' }))

    expect(await screen.findByRole('heading', { name: 'Notice Desk' })).toBeInTheDocument()
    expect(db.roles.find((r) => r.name === 'Notice Desk')).toMatchObject({ societyId: society('GREENWOOD').id, permissions: ['NOTICE_CREATE', 'NOTICE_READ'] })
  })

  it('shows the backend error for a name that is taken', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(routes, '/society/roles/new')
    await user.type(await screen.findByLabelText(/role name/i), 'Gym committee')
    await user.click(screen.getByRole('checkbox', { name: 'Society details & configuration: View' }))
    await user.click(screen.getByRole('button', { name: 'Create role' }))
    expect(await screen.findByText('A role with this name already exists.')).toBeInTheDocument()
  })
})

describe('team and access', () => {
  it('lists the team and changes a person’s roles', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderRoute(routes, '/society/team')
    const row = (await screen.findByText('Neha Sharma')).closest('tr')!
    expect(within(row).getByText('Gym Committee')).toBeInTheDocument()
    expect(within(screen.getByText('Anil Mehta').closest('tr')!).getByText('Treasurer')).toBeInTheDocument()
    // Nobody changes their own roles.
    expect(within(screen.getByText('Society Office').closest('tr')!).queryByRole('button', { name: 'Manage roles' })).not.toBeInTheDocument()

    await user.click(within(row).getByRole('button', { name: 'Manage roles' }))
    const dialog = await screen.findByRole('dialog', { name: /roles of neha sharma/i })
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Treasurer' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }))
    const neha = userBy(NEHA)
    await waitFor(() => expect(db.memberships.some((m) => m.userId === neha.id && m.role === 'TREASURER' && m.status === 'ACTIVE')).toBe(true))
    await waitFor(() => expect(within(screen.getByText('Neha Sharma').closest('tr')!).getByText('Treasurer')).toBeInTheDocument())
  })

  it('shows what a person can do and which role gives it', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(routes, `/society/team/${userBy(NEHA).id}`)
    expect(await screen.findByRole('heading', { name: 'Neha Sharma' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Amenities & bookings: Manage: granted (from Gym Committee)' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Notices & announcements: View: granted (from Resident (Owner / Tenant), Gym Committee)' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /^Maintenance bills & payments: \w+: granted/ })).not.toBeInTheDocument()
  })
})

describe('navigation by permission', () => {
  it('shows a Treasurer only the pages their role allows', async () => {
    const treasurer = await signInAs(DEMO.treasurer)
    expect(homePathFor(treasurer)).toBe('/society/dashboard')
    const user = userEvent.setup()
    renderRoute(<SidebarContent />)
    const nav = await screen.findByRole('navigation', { name: 'Main' })
    for (const page of ['Dashboard', 'Residents', 'Audit log']) {
      expect(within(nav).getByRole('link', { name: page })).toBeInTheDocument()
    }
    for (const page of ['Complaints', 'Security Guards', 'Team & access', 'Roles & permissions', 'Notices']) {
      expect(within(nav).queryByRole('link', { name: page })).not.toBeInTheDocument()
    }
    await user.click(within(nav).getByRole('button', { name: /parking/i }))
    for (const page of ['Payments & receipts', 'Parking rates', 'Parking reports']) {
      expect(within(nav).getByRole('link', { name: page })).toBeInTheDocument()
    }
    for (const page of ['Vehicles', 'Areas & slots', 'Parking settings']) {
      expect(within(nav).queryByRole('link', { name: page })).not.toBeInTheDocument()
    }
  })

  it('starts someone without the dashboard on the first page they may use', async () => {
    const neha = await signInAs(NEHA)
    expect(homePathFor(neha)).toBe('/society/residents')
  })
})
