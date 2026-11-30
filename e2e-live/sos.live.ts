/**
 * @live SOS monitor against the LIVE backend. SKIPPED until the backend ships the emergency-alerts endpoints
 * (proposed contract: mygateappflutter docs/API_INTEGRATION.md § SOS, plus the admin access in
 * docs/audit-dashboard.md C5). Turn it on with SOS_BACKEND=1 once they exist:
 *
 *   SOS_BACKEND=1 npx playwright test -c e2e-live sos
 *
 * A resident raises an alert through the API; the admin sees it arrive on the monitor (banner within one 10 s
 * poll), acknowledges it and resolves it with a note.
 */
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const API = 'http://localhost:8080/api/v1'
const RESIDENT = '9876543210'
const ADMIN = '9876500100'

test.skip(!process.env.SOS_BACKEND, 'Backend has no /emergency-alerts endpoints yet (set SOS_BACKEND=1 when it does)')
test.describe.configure({ mode: 'serial' })

async function token(request: APIRequestContext, mobile: string): Promise<string> {
  const otp = await (await request.post(`${API}/auth/request-otp`, { data: { mobile, countryCode: '+91' } })).json()
  const res = await request.post(`${API}/auth/verify-otp`, { data: { mobile, otp: '123456', requestId: otp.requestId } })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).accessToken as string
}

async function call(request: APIRequestContext, tok: string, method: string, path: string, data?: unknown) {
  const res = await request.fetch(`${API}${path}`, { method, data, headers: { Authorization: `Bearer ${tok}`, 'Idempotency-Key': randomUUID() } })
  const body = await res.text()
  expect(res.ok(), `${method} ${path} -> ${res.status()} ${body}`).toBeTruthy()
  return body ? JSON.parse(body) : null
}

async function signInAdmin(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ADMIN)
  await page.getByRole('button', { name: /send code/i }).click()
  await page.getByLabel('Verification code').fill('123456')
  await page.waitForURL(/\/society\/dashboard/)
}

test('a resident SOS arrives on the monitor, is acknowledged and resolved', async ({ page, request }) => {
  const residentTok = await token(request, RESIDENT)
  const me = await call(request, residentTok, 'GET', '/residents/me')
  const home = me.residencies.find((r: { primary?: boolean }) => r.primary) ?? me.residencies[0]
  const flatId: string = home.flatId ?? home.flat.id

  await signInAdmin(page)
  await page.goto('/society/sos')
  await expect(page.getByRole('heading', { name: 'SOS alerts' })).toBeVisible()
  await page.mouse.click(10, 10) // unlock audio like a real user would

  const alert = await call(request, residentTok, 'POST', '/emergency-alerts', { category: 'MEDICAL', flatId, note: 'Live e2e check' })
  try {
    await expect(page.getByText('New SOS alert')).toBeVisible({ timeout: 25_000 })
    const label: string = alert.flat.label
    await page.getByRole('button', { name: `Acknowledge alert from ${label}` }).click()
    await expect(page.getByText(`Alert from ${label} acknowledged`)).toBeVisible()
    await page.getByRole('button', { name: `Resolve alert from ${label}` }).click()
    await page.getByLabel(/resolution note/i).fill('Live e2e: resolved by the office')
    await page.getByRole('button', { name: 'Resolve alert' }).click()
    await expect(page.getByText(`Alert from ${label} resolved`)).toBeVisible()
  } finally {
    // Leave no open alert behind if the test failed half-way (cancel is the resident's own action).
    await request.post(`${API}/emergency-alerts/${alert.id}/cancel`, { headers: { Authorization: `Bearer ${residentTok}` }, data: { reason: 'e2e cleanup' } })
  }
})
