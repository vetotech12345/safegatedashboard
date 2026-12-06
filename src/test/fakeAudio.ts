// jsdom has no Web Audio. This fake records how many tones were started, and starts "suspended" like a real
// browser does before the first user interaction (autoplay policy).

export class FakeAudioContext {
  static tonesStarted = 0
  state: 'suspended' | 'running' | 'closed' = 'suspended'
  currentTime = 0
  destination = {}

  resume() {
    this.state = 'running'
    return Promise.resolve()
  }

  close() {
    this.state = 'closed'
    return Promise.resolve()
  }

  createOscillator() {
    return {
      type: 'sine',
      frequency: { setValueAtTime: () => {} },
      connect: <T>(node: T) => node,
      start: () => {
        FakeAudioContext.tonesStarted++
      },
      stop: () => {},
    }
  }

  createGain() {
    return {
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: <T>(node: T) => node,
    }
  }
}

/** Installs the fake on window; returns a function that removes it. */
export function installFakeAudio() {
  FakeAudioContext.tonesStarted = 0
  Object.defineProperty(window, 'AudioContext', { value: FakeAudioContext, configurable: true, writable: true })
  return () => {
    Reflect.deleteProperty(window, 'AudioContext')
  }
}
