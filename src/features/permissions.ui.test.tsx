// Buttons follow the fine-grained permissions (V15), against the controlled mock API: a read-only role sees the
// pages but not the actions, a dispatcher assigns without changing anything, a Society Admin sees everything.
// Hiding is only a hint; the (mock) backend refuses the actions anyway.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { ComplaintDetailPage } from '@/features/complaints/pages/ComplaintDetailPage'
import { VehiclesPage } from '@/features/parking/pages/VehiclesPages'
import { rolesApi } from '@/features/roles/api'
import type { MockDb } from '@/mocks/db'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'

let db: MockDb
const READ_ONLY = '9876500171'
const DISPATCHER = '9876500172'

beforeEach(() => {
  db = setupMockApi()
})

const openComplaint = () => {
  const greenwood = db.societies.find((s) => s.code === 'GREENWOOD')!
  return db.complaints.find((c) => c.societyId === greenwood.id && c.status === 'OPEN')!
}
const optionValues = (select: HTMLElement) => [...(select as HTMLSelectElement).options].map((o) => o.value)

/** Gives a new Greenwood person the role (a template or a custom role's code) and signs in as them. */
async function signInWith(role: string, mobile: string, name: string) {
  await signInAs(DEMO.greenwoodAdmin)
  await rolesApi.assign(role, { mobile, countryCode: '+91', name, email: null })
  await signInAs(mobile)
  return db.users.find((u) => u.mobile === mobile)!
}

const showComplaint = (id: string) =>
  renderRoute([{ path: '/society/complaints/:id', element: <ComplaintDetailPage /> }], `/society/complaints/${id}`)

describe('complaints', () => {
  it('a read-only admin reads a complaint but cannot work on or assign it', async () => {
    await signInWith('READ_ONLY_ADMIN', READ_ONLY, 'Rohit Readonly')
    const complaint = openComplaint()
    showComplaint(complaint.id)
    expect(await screen.findByRole('heading', { name: complaint.title })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start work' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Assigned to' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^save/i })).not.toBeInTheDocument()
  })

  it('a dispatcher assigns it to staff who handle complaints, without changing it', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const role = await rolesApi.create({ name: 'Dispatcher', description: null, permissions: ['COMPLAINT_VIEW', 'COMPLAINT_ASSIGN'] })
    const dispatcher = await signInWith(role.code, DISPATCHER, 'Dina Dispatcher')
    const admin = db.users.find((u) => u.mobile === DEMO.greenwoodAdmin)!
    const complaint = openComplaint()
    const user = userEvent.setup()
    showComplaint(complaint.id)

    const assignee = await screen.findByRole('combobox', { name: 'Assigned to' })
    expect(screen.queryByLabelText('Admin remarks')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start work' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
    // The Society Admin works on complaints (COMPLAINT_EDIT); the dispatcher only assigns them.
    await waitFor(() => expect(optionValues(assignee)).toContain(admin.id))
    expect(optionValues(assignee)).not.toContain(dispatcher.id)

    await user.selectOptions(assignee, admin.id)
    await user.click(screen.getByRole('button', { name: 'Save assignment' }))
    await waitFor(() => expect(db.complaints.find((c) => c.id === complaint.id)?.assignedToUserId).toBe(admin.id))
  })

  it('a Society Admin works on, comments on and assigns it', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    showComplaint(openComplaint().id)
    expect(await screen.findByRole('button', { name: 'Start work' })).toBeInTheDocument()
    expect(screen.getByLabelText('Add a comment')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Assigned to' })).toBeInTheDocument()
    expect(screen.getByLabelText('Admin remarks')).toBeInTheDocument()
  })
})

describe('vehicles', () => {
  it('a read-only admin lists vehicles without register, approve or export buttons', async () => {
    await signInWith('READ_ONLY_ADMIN', READ_ONLY, 'Rohit Readonly')
    renderRoute(<VehiclesPage />)
    expect(await screen.findByRole('columnheader', { name: 'Registration' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1))
    expect(screen.queryByRole('button', { name: /register vehicle/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /approve/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument()
  })

  it('a Society Admin registers and exports them', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    renderRoute(<VehiclesPage />)
    expect(await screen.findByRole('button', { name: /register vehicle/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /export/i })).toBeInTheDocument()
  })
})
