// DEVELOPMENT ONLY. Holds the mock database. State is kept in sessionStorage so a page reload keeps
// your demo changes and session (like a real server would); closing the tab or "Reset demo data" starts over.

import { MOCK_DB_VERSION, type MockDb } from './db'
import { createSeed } from './seed'

const KEY = 'mg.mockdb'
let db: MockDb | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null
let persist = true

function load(): MockDb | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as MockDb
    return parsed.version === MOCK_DB_VERSION ? parsed : null
  } catch {
    return null
  }
}

export function getDb(): MockDb {
  if (!db) db = (persist && load()) || createSeed()
  return db
}

function save() {
  saveTimer = null
  if (!persist || !db) return
  try {
    sessionStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    // Quota exceeded or storage blocked: keep working in memory.
  }
}

export function scheduleSave() {
  if (!persist || !db) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(save, 150)
}

// A reload or navigation within the debounce window would otherwise lose the last change.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (!saveTimer) return
    clearTimeout(saveTimer)
    save()
  })
}

/** Fresh sample data. Signed-in sessions are kept so the reset does not log you out. */
export function resetMockDb(options: { keepSessions?: boolean } = {}) {
  const sessions = options.keepSessions && db ? db.sessions : []
  db = createSeed()
  db.sessions = sessions.filter((s) => db!.users.some((u) => u.id === s.userId))
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // ignore
  }
  scheduleSave()
}

/** Tests: deterministic in-memory database without storage. */
export function setupMemoryDb(seedNow?: Date) {
  persist = false
  db = createSeed(seedNow)
  return db
}
