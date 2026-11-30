// Maintenance bills page against the controlled mock API (fictional data, proposed contract), not a live backend.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequirePermission } from '@/features/auth/guards'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { formatPaise, toPaise } from '@/utils/money'
import { billingApi } from './api'
import { BillsPage } from './pages/BillsPage'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gw = () => society('GREENWOOD').id

beforeEach(() => {
  db = setupMockApi()
})

const renderPage = (search = '') => renderRoute([{ path: '/society/billing', element: <BillsPage /> }], `/society/billing${search}`)
const rowOf = async (number: string) => (await screen.findByText(number)).closest('tr')!

describe('bills: access and states', () => {
  it('sends users without the permission to "Access denied"', async () => {
    await signInAs(DEMO.superAdmin)
    renderRoute(
      [
        { element: <RequirePermission permission="BILLING_VIEW" />, children: [{ path: '/society/billing', element: <BillsPage /> }] },
        { path: '/unauthorized', element: <h1>Access denied</h1> },
      ],
      '/society/billing',
    )
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('shows "Access denied" for another society, an error with retry, and the empty state', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: gw() })
    let view = renderPage()
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
    view.unmount()

    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(billingApi, 'bills').mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    view = renderPage()
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    view.unmount()
    list.mockRestore()

    await signInAs(DEMO.superAdmin)
    useSocietyStore.setState({ societyId: society('SILVEROAK').id, societyName: 'Silver Oak' })
    renderPage()
    expect(await screen.findByText('No bills yet')).toBeInTheDocument()
  })
})

describe('bills list', () => {
  it('lists bills with total, paid, balance, status and overdue flag', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [bill] = (await billingApi.bills({ status: 'PARTIALLY_PAID', overdue: true, size: 1 })).content
    renderPage(`?flatId=${bill.flat.id}`)
    const row = await rowOf(bill.number)
    expect(within(row).getByText(formatPaise(toPaise(bill.total.amount)))).toBeInTheDocument()
    expect(within(row).getByText(formatPaise(toPaise(bill.balance.amount)))).toBeInTheDocument()
    expect(within(row).getByText('Partly paid')).toBeInTheDocument()
    expect(within(row).getByText('Overdue')).toBeInTheDocument()
  })

  it('filters overdue bills', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const spy = vi.spyOn(billingApi, 'bills')
    renderPage('?status=OVERDUE')
    const table = await screen.findByRole('table', { name: 'Maintenance bills' })
    await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(1))
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.every((r) => within(r).queryByText('Overdue'))).toBe(true)
    expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ overdue: true, status: undefined }), expect.anything())
  })

  it('opens a bill with its lines and payments', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [bill] = (await billingApi.bills({ status: 'PARTIALLY_PAID', size: 1 })).content
    const user = userEvent.setup()
    renderPage(`?flatId=${bill.flat.id}&status=PARTIALLY_PAID`)
    await user.click(await rowOf(bill.number))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('Maintenance')).toBeInTheDocument()
    expect(within(drawer).getByText('Sinking fund')).toBeInTheDocument()
    expect(within(drawer).getByRole('region', { name: 'Payments' })).toHaveTextContent(formatPaise(toPaise(bill.payments[0].amount.amount)))
  })
})

describe('recording payments', () => {
  it('records a partial payment, showing what stays due (in exact paise)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [bill] = (await billingApi.bills({ status: 'UNPAID', size: 1 })).content
    const user = userEvent.setup()
    renderPage(`?flatId=${bill.flat.id}&status=UNPAID`)
    await user.click(within(await rowOf(bill.number)).getByRole('button', { name: `Record payment for ${bill.number}` }))
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByLabelText(/^amount/i)
    expect(amount).toHaveValue(bill.balance.amount)
    expect(dialog).toHaveTextContent('This pays the bill in full.')

    await user.clear(amount)
    await user.type(amount, '1000.10')
    expect(dialog).toHaveTextContent(`Still due after this payment: ${formatPaise(toPaise(bill.balance.amount) - 100010)}`)
    await user.selectOptions(within(dialog).getByLabelText(/^mode/i), 'UPI')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    expect(await within(dialog).findByText('Enter the transaction or cheque reference')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/^reference/i), 'UPI/778899')
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    expect(await screen.findByText(/^Payment recorded/)).toBeInTheDocument()
    const row = db.billing.bills.find((b) => b.id === bill.id)!
    expect(row.payments).toEqual([expect.objectContaining({ amountPaise: 100010, mode: 'UPI', reference: 'UPI/778899' })])
  })

  it('refuses more than the balance before calling the server', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [bill] = (await billingApi.bills({ status: 'UNPAID', size: 1 })).content
    const record = vi.spyOn(billingApi, 'recordPayment')
    const user = userEvent.setup()
    renderPage(`?flatId=${bill.flat.id}&status=UNPAID`)
    await user.click(within(await rowOf(bill.number)).getByRole('button', { name: `Record payment for ${bill.number}` }))
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByLabelText(/^amount/i)
    await user.clear(amount)
    await user.type(amount, String(toPaise(bill.balance.amount) / 100 + 1))
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))
    expect(await within(dialog).findByText('More than the balance')).toBeInTheDocument()
    expect(record).not.toHaveBeenCalled()
  })

  it('offers no payment action on a paid bill', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const [bill] = (await billingApi.bills({ status: 'PAID', size: 1 })).content
    renderPage(`?flatId=${bill.flat.id}&status=PAID`)
    expect(within(await rowOf(bill.number)).queryByRole('button', { name: /record payment/i })).not.toBeInTheDocument()
  })
})
