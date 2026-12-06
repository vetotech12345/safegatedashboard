// Arrival of a new SOS while the monitor is open, driven by fake timers: the mock's scenario raises an alert after
// N seconds, the 10 s poll picks it up, and the banner and alarm fire. Fictional data, proposed contract.
import { focusManager } from '@tanstack/react-query'
import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MockDb } from '@/mocks/db'
import { scheduleEmergencyAlert } from '@/mocks/sosSeed'
import { FakeAudioContext, installFakeAudio } from '@/test/fakeAudio'
import { DEMO, renderRoute, setupMockApi, signInAs } from '@/test/utils'
import { sosApi } from './api'
import { SosMonitorPage } from './pages/SosMonitorPage'

let db: MockDb
let removeAudio: () => void
const greenwood = () => db.societies.find((s) => s.code === 'GREENWOOD')!

beforeEach(() => {
  // shouldAdvanceTime keeps promises and RTL's waitFor moving while we jump the clock.
  vi.useFakeTimers({ shouldAdvanceTime: true })
  db = setupMockApi()
  removeAudio = installFakeAudio()
})

afterEach(() => {
  focusManager.setFocused(undefined)
  removeAudio()
  vi.useRealTimers()
})

async function openMonitor() {
  await signInAs(DEMO.greenwoodAdmin)
  renderRoute([{ path: '/society/sos', element: <SosMonitorPage /> }], '/society/sos')
  await screen.findByRole('columnheader', { name: 'Flat' })
  await screen.findAllByText('Medical')
}

describe('new SOS arrival', () => {
  it('does not announce alerts that were already open when the monitor loaded', async () => {
    await openMonitor()
    await act(() => vi.advanceTimersByTimeAsync(21_000))
    expect(screen.queryByText(/new sos alert/i)).not.toBeInTheDocument()
  })

  it('shows the red banner and plays the alarm when an alert arrives after N seconds', async () => {
    await openMonitor()
    // Any click unlocks audio (browser autoplay rule).
    fireEvent.pointerDown(document.body)
    await act(() => vi.advanceTimersByTimeAsync(0))

    scheduleEmergencyAlert(db, { societyId: greenwood().id, afterMs: 15_000, category: 'FIRE', note: 'Smoke in the stairwell' })
    await act(() => vi.advanceTimersByTimeAsync(9_000))
    expect(screen.queryByText('New SOS alert')).not.toBeInTheDocument()

    // The scheduled alert is due at 15 s; the poll at 20 s brings it in.
    await act(() => vi.advanceTimersByTimeAsync(12_000))
    const banner = (await screen.findByText('New SOS alert')).closest('[role="alert"]') as HTMLElement
    expect(banner).toHaveTextContent('Fire')
    expect(banner.querySelector('svg')).toHaveClass('motion-safe:animate-pulse')
    expect(FakeAudioContext.tonesStarted).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss new alert banner' }))
    expect(screen.queryByText('New SOS alert')).not.toBeInTheDocument()
  })

  it('shows the banner but stays silent when the alarm sound is off', async () => {
    localStorage.setItem('sg.sos.sound', 'off')
    await openMonitor()
    fireEvent.pointerDown(document.body)
    scheduleEmergencyAlert(db, { societyId: greenwood().id, afterMs: 1_000 })
    await act(() => vi.advanceTimersByTimeAsync(11_000))
    expect(await screen.findByText('New SOS alert')).toBeInTheDocument()
    expect(FakeAudioContext.tonesStarted).toBe(0)
  })

  it('stops polling while the tab is hidden and refreshes when it is visible again', async () => {
    await openMonitor()
    const list = vi.spyOn(sosApi, 'list')
    focusManager.setFocused(false)
    await act(() => vi.advanceTimersByTimeAsync(35_000))
    expect(list).not.toHaveBeenCalled()
    focusManager.setFocused(true)
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(list).toHaveBeenCalled()
  })
})
