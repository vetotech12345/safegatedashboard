import { useCallback, useEffect, useRef, useState } from 'react'

const STORAGE_KEY = 'sg.sos.sound'

type AudioContextClass = typeof AudioContext

function audioContextClass(): AudioContextClass | null {
  if (typeof window === 'undefined') return null
  // Older Safari only has the prefixed constructor.
  const w: Window & { webkitAudioContext?: AudioContextClass } = window
  return window.AudioContext ?? w.webkitAudioContext ?? null
}

function readPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

/** Three short high beeps, generated with Web Audio (no sound file to load). */
function beep(ctx: AudioContext) {
  const start = ctx.currentTime
  for (let i = 0; i < 3; i++) {
    const t = start + i * 0.35
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(880, t)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.26)
  }
}

/**
 * Alarm sound for new SOS alerts.
 *
 * - On / off is remembered in localStorage (on by default).
 * - Browsers block audio until the user interacts with the page, so the AudioContext is created and resumed on the
 *   first pointer or key press anywhere (or when the toggle is switched on). `unlocked` says whether that happened.
 */
export function useAlarmSound() {
  const [enabled, setEnabledState] = useState(readPreference)
  const [unlocked, setUnlocked] = useState(false)
  const ctxRef = useRef<AudioContext | null>(null)
  const supported = audioContextClass() !== null

  const unlock = useCallback(() => {
    const Ctx = audioContextClass()
    if (!Ctx) return
    ctxRef.current ??= new Ctx()
    const ctx = ctxRef.current
    void ctx.resume().then(
      () => setUnlocked(ctx.state === 'running'),
      () => setUnlocked(false),
    )
  }, [])

  useEffect(() => {
    if (!supported) return
    const onInteraction = () => {
      unlock()
      window.removeEventListener('pointerdown', onInteraction)
      window.removeEventListener('keydown', onInteraction)
    }
    window.addEventListener('pointerdown', onInteraction)
    window.addEventListener('keydown', onInteraction)
    return () => {
      window.removeEventListener('pointerdown', onInteraction)
      window.removeEventListener('keydown', onInteraction)
    }
  }, [supported, unlock])

  useEffect(() => () => void ctxRef.current?.close().catch(() => {}), [])

  const setEnabled = useCallback(
    (on: boolean) => {
      setEnabledState(on)
      try {
        localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
      } catch {
        // Storage can be unavailable (private mode); the choice then lasts for this page only.
      }
      if (on) unlock()
    },
    [unlock],
  )

  /** Plays the alarm if sound is on and the browser allowed audio. Returns whether it played. */
  const play = useCallback(() => {
    const ctx = ctxRef.current
    if (!enabled || !ctx || ctx.state !== 'running') return false
    beep(ctx)
    return true
  }, [enabled])

  return { enabled, setEnabled, supported, unlocked, play }
}
