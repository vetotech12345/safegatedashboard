// Billing admin pages (generate, rates, defaulters) against the controlled mock API (fictional data, proposed
// contract), not a live backend.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockDb } from '@/mocks/db'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { formatDate, toLocalDateString } from '@/utils/format'
import { formatPaise, sumPaise, toPaise } from '@/utils/money'
import { billingApi } from './api'
import { DefaultersPage } from './pages/DefaultersPage'
import { GenerateBillsPage } from './pages/GenerateBillsPage'
import { RateConfigPage } from './pages/RateConfigPage'
import { formatPeriod, periodOf } from './period'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gw = () => society('GREENWOOD').id
const gwFlats = () => db.flats.filter((f) => f.societyId === gw() && f.status === 'ACTIVE').length

beforeEach(() => {
  db = setupMockApi()
})

describe('generate bills', () => {
  const renderPage = () => renderRoute([{ path: '/society/billing/generate', element: <GenerateBillsPage /> }], '/society/billing/generate')

  it('asks for rates first in a society without them', async () => {
    await signInAs(DEMO.superAdmin)
    useSocietyStore.setState({ societyId: society('SILVEROAK').id, societyName: 'Silver Oak' })
    renderPage()
    expect(await screen.findByText('Set the rates first')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument()
  })

  it('previews (saving nothing), creates the bills, and a second run of the month creates none', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const generate = vi.spyOn(billingApi, 'generate')
    const user = userEvent.setup()
    const month = formatPeriod(periodOf(new Date()))
    const before = db.billing.bills.length
    const view = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Preview' }))
    const preview = await screen.findByRole('region', { name: 'Preview' })
    expect(preview).toHaveTextContent(`${gwFlats()} new bills totalling`)
    expect(db.billing.bills.length).toBe(before)
    expect(within(preview).getByRole('table', { name: 'Bills to be created' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `Create ${gwFlats()} bills` }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Create bills' }))
    expect(await screen.findByText(`${month}: ${gwFlats()} bills created`)).toBeInTheDocument()
    expect(db.billing.bills.length).toBe(before + gwFlats())
    expect(generate).toHaveBeenCalledWith(periodOf(new Date()), expect.stringMatching(/.{8,}/)) // an Idempotency-Key is sent
    view.unmount()

    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Preview' }))
    expect(await screen.findByText(`Every flat already has a bill for ${month}. Generating again creates nothing.`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Create \d+ bills$/ })).not.toBeInTheDocument()
    expect(db.billing.bills.length).toBe(before + gwFlats())
  })
})

describe('rates', () => {
  const renderPage = () => renderRoute([{ path: '/society/billing/settings', element: <RateConfigPage /> }], '/society/billing/settings')

  it('loads the rates and shows an exact example bill as they are edited', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('1,450 sq ft flat: ₹5,200.00')).toBeInTheDocument() // 1450 × 3.00 + 500 + 350
    const rate = within(screen.getByRole('group', { name: 'Charge 1' })).getByLabelText(/^rate/i)
    await user.clear(rate)
    await user.type(rate, '3.25')
    expect(screen.getByText('1,450 sq ft flat: ₹5,562.50')).toBeInTheDocument() // 4712.50 + 850, no float drift
    expect(screen.getByText('1,080 sq ft flat: ₹4,360.00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save rates' }))
    expect(await screen.findByText('Rates saved')).toBeInTheDocument()
    expect(db.billing.configs.find((c) => c.societyId === gw())!.components[0].ratePaise).toBe(325)
  })

  it('adds a charge and validates it', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(/1,450 sq ft flat/)
    await user.click(screen.getByRole('button', { name: 'Add charge' }))
    const added = screen.getByRole('group', { name: 'Charge 4' })
    await user.type(within(added).getByLabelText(/^code/i), 'MAINT')
    await user.type(within(added).getByLabelText(/^name/i), 'Lift upkeep')
    await user.type(within(added).getByLabelText(/^rate/i), '1.005')
    await user.click(screen.getByRole('button', { name: 'Save rates' }))
    expect(await within(added).findByText('Codes must be unique')).toBeInTheDocument()
    expect(within(added).getByText(/up to 2 decimals/)).toBeInTheDocument()
  })
})

describe('defaulters', () => {
  const renderPage = () => renderRoute([{ path: '/society/billing/defaulters', element: <DefaultersPage /> }], '/society/billing/defaulters')

  it('shows ageing buckets with totals summed in paise, and exports the report', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const today = toLocalDateString(new Date())
    const rows = await billingApi.defaulters(today)
    const files: { name: string; blob: Blob }[] = []
    let last: Blob | null = null
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: (b: Blob) => ((last = b), 'blob:test') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => {} })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      files.push({ name: this.download, blob: last! })
    })
    renderPage()
    const totals = await screen.findByRole('region', { name: 'Overdue totals' })
    expect(totals).toHaveTextContent(`Flats overdue${rows.length}`)
    expect(totals).toHaveTextContent(`Total overdue${formatPaise(sumPaise(rows.map((r) => r.totalOverdue)))}`)
    expect(totals).toHaveTextContent(`Over 90 days${formatPaise(sumPaise(rows.map((r) => r.buckets.days90plus)))}`)
    const top = within(screen.getByRole('table', { name: 'Defaulters' })).getAllByRole('row')[1]
    expect(top).toHaveTextContent(rows[0].flat.label)
    expect(top).toHaveTextContent(formatDate(rows[0].oldestDueDate))

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(files[0].name).toBe(`maintenance-defaulters-${today}.csv`)
    const lines = (await files[0].blob.text()).replace(/^﻿/, '').split('\r\n')
    expect(lines[0]).toBe('Flat,Overdue bills,Oldest due date,0–30 days (INR),31–60 days (INR),61–90 days (INR),Over 90 days (INR),Total overdue (INR)')
    expect(lines).toHaveLength(rows.length + 1)
    const first = lines[1].split(',')
    expect(first[0]).toBe(rows[0].flat.label)
    expect(first[7]).toBe(rows[0].totalOverdue.amount)
    expect(sumPaise(first.slice(3, 7).map((amount) => ({ amount, currency: 'INR' })))).toBe(toPaise(first[7]))
  })

  it('recomputes for an earlier "as of" date and shows the empty state when nothing was overdue', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const spy = vi.spyOn(billingApi, 'defaulters')
    renderPage()
    await screen.findByRole('region', { name: 'Overdue totals' })
    fireEvent.change(screen.getByLabelText('As of'), { target: { value: '2020-01-01' } })
    expect(await screen.findByText('No overdue maintenance')).toBeInTheDocument()
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith('2020-01-01', expect.anything()))
  })
})
