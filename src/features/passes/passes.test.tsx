// Gate & kid pass log against the controlled mock API (fictional data, proposed contract), not a live backend.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequirePermission } from '@/features/auth/guards'
import type { MockDb } from '@/mocks/db'
import { ApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { toLocalDateString } from '@/utils/format'
import { gatePassesApi, kidPassesApi } from './api'
import { filterGatePasses, filterKidPasses } from './filters'
import { PassesPage } from './pages/PassesPage'
import type { GatePass, KidExitPass, PassFilters } from './types'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!

beforeEach(() => {
  db = setupMockApi()
})

const renderPage = (search = '') => renderRoute([{ path: '/society/passes', element: <PassesPage /> }], `/society/passes${search}`)

async function allGatePasses(): Promise<GatePass[]> {
  const [c, p] = await Promise.all([gatePassesApi.list({ scope: 'CURRENT', size: 100 }), gatePassesApi.list({ scope: 'PAST', size: 100 })])
  return [...c.content, ...p.content]
}
async function allKidPasses(): Promise<KidExitPass[]> {
  const [c, p] = await Promise.all([kidPassesApi.list({ scope: 'CURRENT', size: 100 }), kidPassesApi.list({ scope: 'PAST', size: 100 })])
  return [...c.content, ...p.content]
}

/** Captures what downloadCsv hands to the browser: filename and CSV text. */
function captureDownloads() {
  const files: { name: string; blob: Blob }[] = []
  let last: Blob | null = null
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: (b: Blob) => ((last = b), 'blob:test') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => {} })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push({ name: this.download, blob: last! })
  })
  return files
}
const csvLines = async (blob: Blob) => (await blob.text()).replace(/^﻿/, '').split('\r\n')

describe('pass log: access and states', () => {
  it('sends users without the permission to "Access denied"', async () => {
    await signInAs(DEMO.superAdmin)
    renderRoute(
      [
        { element: <RequirePermission permission="GATE_PASS_LOG_VIEW" />, children: [{ path: '/society/passes', element: <PassesPage /> }] },
        { path: '/unauthorized', element: <h1>Access denied</h1> },
      ],
      '/society/passes',
    )
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
  })

  it('shows "Access denied" when the backend refuses another society', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    renderPage()
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
  })

  it('shows loading, then an error with retry', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = vi.spyOn(gatePassesApi, 'list').mockReturnValue(new Promise(() => {}))
    const view = renderPage()
    expect(await screen.findByLabelText('Loading')).toHaveAttribute('aria-busy', 'true')
    view.unmount()
    list.mockRejectedValue(new ApiError({ kind: 'server', status: 500 }))
    renderPage()
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
  })

  it('shows empty states for a society without passes and for filters that match nothing', async () => {
    await signInAs(DEMO.superAdmin)
    const silverOak = society('SILVEROAK')
    useSocietyStore.setState({ societyId: silverOak.id, societyName: silverOak.name })
    const view = renderPage('?tab=kids')
    expect(await screen.findByText('No kid exit passes yet')).toBeInTheDocument()
    view.unmount()
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    renderPage('?q=nothing-matches-this')
    expect(await screen.findByText('No matching results')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /export 0 to csv/i })).toBeDisabled()
  })
})

describe('gate pass log', () => {
  it('lists passes from both scopes and says filters run in the browser', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const all = await allGatePasses()
    renderPage()
    expect(await screen.findByText(new RegExp(`over all ${all.length} passes`))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Export ${all.length} to CSV` })).toBeEnabled()
    for (const header of ['Code', 'Flat', 'Purpose', 'Items', 'Carrier', 'Valid', 'Status', 'Checked at gate']) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument()
    }
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
  })

  const daysAgoLocal = (n: number) => toLocalDateString(new Date(Date.now() - n * 86_400_000))
  it.each<[string, (all: GatePass[]) => PassFilters]>([
    ['status + purpose', () => ({ status: 'EXITED', type: 'SHIFTING' })],
    ['date range + status', () => ({ from: daysAgoLocal(29), to: daysAgoLocal(0), status: 'REJECTED' })],
    ['flat + open date range', (all) => ({ flatId: all[0].flat.id, from: daysAgoLocal(30) })],
    ['date range + flat + status + purpose', (all) => {
      const p = all.find((x) => x.status === 'EXITED')!
      const day = toLocalDateString(new Date(p.validFrom))
      return { from: day, to: day, flatId: p.flat.id, status: 'EXITED', type: p.purpose }
    }],
  ])('applies %s from the URL and exports exactly the filtered set', async (_name, makeFilters) => {
    await signInAs(DEMO.greenwoodAdmin)
    const all = await allGatePasses()
    const filters = makeFilters(all)
    const expected = filterGatePasses(all, filters)
    expect(expected.length).toBeGreaterThan(0)
    expect(expected.length).toBeLessThan(all.length)
    const files = captureDownloads()
    const search = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1])).toString()
    renderPage(`?${search}&size=10`)
    fireEvent.click(await screen.findByRole('button', { name: `Export ${expected.length} to CSV` }))
    expect(files).toHaveLength(1)
    const lines = await csvLines(files[0].blob)
    expect(lines).toHaveLength(expected.length + 1) // header + every filtered pass, not just the 10 on screen
    expect(new Set(lines.slice(1).map((l) => l.split(',')[0]))).toEqual(new Set(expected.map((p) => p.code)))
    expect(files[0].name).toBe(filters.to ? `gate-passes-${filters.from}-to-${filters.to}.csv` : filters.from ? `gate-passes-from-${filters.from}.csv` : 'gate-passes-all-dates.csv')
  })

  it('narrows the list as filters are changed on screen', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const all = await allGatePasses()
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('button', { name: `Export ${all.length} to CSV` })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'REJECTED')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Purpose' }), 'REPAIR')
    const expected = filterGatePasses(all, { status: 'REJECTED', type: 'REPAIR' })
    expect(await screen.findByRole('button', { name: `Export ${expected.length} to CSV` })).toBeInTheDocument()
    const from = toLocalDateString(new Date(Date.now() - 7 * 86_400_000))
    fireEvent.change(screen.getByLabelText('Valid on or after'), { target: { value: from } })
    const narrowed = filterGatePasses(all, { status: 'REJECTED', type: 'REPAIR', from })
    expect(await screen.findByRole('button', { name: `Export ${narrowed.length} to CSV` })).toBeInTheDocument()
  })

  it('pages the filtered set in the browser', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const all = await allGatePasses()
    renderPage('?size=10')
    await screen.findByRole('button', { name: `Export ${all.length} to CSV` })
    const table = screen.getByRole('table', { name: 'Gate passes' })
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(11)) // header + 10
  })
})

describe('kid exit pass log', () => {
  it('switches tabs, filters alone vs accompanied and exports the filtered set', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const all = await allKidPasses()
    const files = captureDownloads()
    const user = userEvent.setup()
    renderPage('?status=EXITED')
    await screen.findByRole('button', { name: /export \d+ to csv/i })
    await user.click(screen.getByRole('tab', { name: 'Kid exit passes' }))
    // Status and type belong to one log, so switching tabs clears them.
    expect(await screen.findByRole('button', { name: `Export ${all.length} to CSV` })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Goes' }), 'ACCOMPANIED')
    const expected = filterKidPasses(all, { type: 'ACCOMPANIED' })
    expect(expected.length).toBeGreaterThan(0)
    await user.click(await screen.findByRole('button', { name: `Export ${expected.length} to CSV` }))
    const lines = await csvLines(files[0].blob)
    expect(files[0].name).toBe('kid-exit-passes-all-dates.csv')
    expect(lines[0].split(',').slice(0, 3)).toEqual(['Flat', 'Child', 'Companion'])
    expect(lines).toHaveLength(expected.length + 1)
    expect(lines.slice(1).every((l) => !l.split(',')[2].startsWith('Alone'))).toBe(true)
  })
})
