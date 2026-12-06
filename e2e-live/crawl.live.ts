/**
 * Live crawl: drives the dashboard against a RUNNING Spring Boot backend (dev profile, demo data) and reports
 * every failed API call, console error, uncaught exception and visible error state, page by page.
 *
 *   VITE_USE_MOCK=false npx vite --port 5173      # in one terminal (backend on :8080)
 *   npx playwright test -c e2e-live
 */
import { test, type Page } from '@playwright/test'
import fs from 'node:fs'

const SOCIETY_PAGES = [
  'dashboard', 'towers', 'flats', 'residents', 'residents/pending', 'guards', 'gates', 'visitors', 'deliveries',
  'domestic-help', 'complaints', 'notices', 'notices/new', 'reports', 'users', 'audit', 'settings',
  'parking/overview', 'parking/vehicles', 'parking/areas', 'parking/slots', 'parking/allocations', 'parking/permits',
  'parking/requests', 'parking/visitor-parking', 'parking/common', 'parking/sessions', 'parking/paid',
  'parking/rates', 'parking/payments', 'parking/reports', 'parking/settings',
  // Backend V16: the office on SOS, polls & events and the gate pass log.
  'sos', 'community', 'passes',
]
// List pages whose first row opens a detail page
const SOCIETY_DETAILS = [
  'flats', 'residents', 'guards', 'visitors', 'deliveries', 'domestic-help', 'complaints', 'notices',
  'parking/vehicles', 'parking/areas', 'parking/requests', 'parking/sessions', 'parking/payments',
]
const ADMIN_PAGES = ['dashboard', 'societies', 'societies/new', 'users', 'reports', 'settings']
const COMMON_PAGES = ['/profile', '/notifications']

type Problem = { page: string; kind: string; detail: string }
const problems: Problem[] = []

function watch(page: Page, current: { url: string }) {
  page.on('response', async (r) => {
    if (r.url().includes(':8080') && r.status() >= 400) {
      let body = ''
      try { body = (await r.text()).slice(0, 300) } catch { /* ignore */ }
      problems.push({ page: current.url, kind: `HTTP ${r.status()}`, detail: `${r.request().method()} ${r.url().replace(/^.*:8080/, '')} ${body}` })
    }
  })
  page.on('pageerror', (e) => problems.push({ page: current.url, kind: 'exception', detail: String(e).slice(0, 300) }))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push({ page: current.url, kind: 'console', detail: m.text().slice(0, 300) })
  })
}

async function signIn(page: Page, mobile: string, landing: RegExp) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(mobile)
  await page.getByRole('button', { name: /send code/i }).click()
  await page.getByLabel('Verification code').fill('123456')
  await page.waitForURL(landing, { timeout: 30_000 })
}

async function visit(page: Page, current: { url: string }, url: string) {
  current.url = url
  await page.goto(url)
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(400)
  const errorUi = page
    .locator('main [role="alert"]')
    .or(page.getByText(/something went wrong|could not load|failed to load|couldn.t load/i))
  const n = await errorUi.count()
  for (let i = 0; i < n; i++) {
    const t = (await errorUi.nth(i).innerText().catch(() => '')).trim()
    if (t) problems.push({ page: url, kind: 'error UI', detail: t.slice(0, 200) })
  }
}

async function openFirst(page: Page, current: { url: string }, list: string) {
  await visit(page, current, list)
  const link = page.locator(`main a[href*="${list}/"]:not([href$="/new"]), main [data-row-card]`).first()
  if (!(await link.isVisible().catch(() => false))) {
    problems.push({ page: list, kind: 'no rows', detail: 'list empty or not rendered — detail page not checked' })
    return
  }
  await link.click()
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(400)
  current.url = page.url().replace(/^https?:\/\/[^/]+/, '') + ' (detail)'
  await visit(page, current, page.url().replace(/^https?:\/\/[^/]+/, ''))
}

test.describe.configure({ mode: 'serial' })

test('society admin', async ({ page }) => {
  test.setTimeout(600_000)
  const current = { url: '/login' }
  watch(page, current)
  await signIn(page, '9876500100', /\/society\/dashboard/)
  for (const p of SOCIETY_PAGES) await visit(page, current, `/society/${p}`)
  for (const p of COMMON_PAGES) await visit(page, current, p)
  for (const p of SOCIETY_DETAILS) await openFirst(page, current, `/society/${p}`)
})

test('platform admin', async ({ page }) => {
  test.setTimeout(300_000)
  const current = { url: '/login' }
  watch(page, current)
  await signIn(page, '9876500000', /\/admin\/dashboard/)
  for (const p of ADMIN_PAGES) await visit(page, current, `/admin/${p}`)
  await openFirst(page, current, '/admin/societies')
})

test.afterAll(() => {
  fs.writeFileSync('e2e-live/problems.json', JSON.stringify(problems, null, 2))
  console.log(`\n${problems.length} problems written to e2e-live/problems.json`)
})
