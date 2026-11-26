/**
 * Admin write workflows against the LIVE backend. Each test creates its own pending data through the API as a
 * resident or guard, then completes the action in the dashboard as the society admin.
 *
 *   npx playwright test -c e2e-live workflows
 */
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const API = 'http://localhost:8080/api/v1'
const RESIDENT = '9876543210'
const GUARD = '9876500001'
const ADMIN = '9876500100'

async function token(request: APIRequestContext, mobile: string): Promise<string> {
  const otp = await (await request.post(`${API}/auth/request-otp`, { data: { mobile, countryCode: '+91' } })).json()
  const res = await request.post(`${API}/auth/verify-otp`, { data: { mobile, otp: '123456', requestId: otp.requestId } })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).accessToken as string
}

async function call(request: APIRequestContext, tok: string, method: string, path: string, data?: unknown) {
  const res = await request.fetch(`${API}${path}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${tok}`, 'Idempotency-Key': randomUUID() },
  })
  const body = await res.text()
  expect(res.ok(), `${method} ${path} -> ${res.status()} ${body}`).toBeTruthy()
  return body ? JSON.parse(body) : null
}

function plate() {
  const L = () => String.fromCharCode(65 + Math.floor(Math.random() * 26))
  return `KA${10 + Math.floor(Math.random() * 89)}${L()}${L()}${1000 + Math.floor(Math.random() * 9000)}`
}

/** "KA12AB1234" → "KA 12 AB 1234" (how the dashboard displays Indian plates). */
const spaced = (p: string) => p.replace(/^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$/, '$1 $2 $3 $4')

async function signInAdmin(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(ADMIN)
  await page.getByRole('button', { name: /send code/i }).click()
  await page.getByLabel('Verification code').fill('123456')
  await page.waitForURL(/\/society\/dashboard/)
}

test.describe.configure({ mode: 'serial' })

let residentTok: string
let flatId: string

test.beforeAll(async ({ request }) => {
  residentTok = await token(request, RESIDENT)
  const me = await call(request, residentTok, 'GET', '/residents/me')
  const home = me.residencies.find((r: { primary?: boolean }) => r.primary) ?? me.residencies[0]
  flatId = home.flatId ?? home.flat.id
})

test.beforeEach(async ({ page }) => {
  await signInAdmin(page)
})

test('approving a pending vehicle removes it from the approval queue', async ({ page, request }) => {
  const number = plate()
  await call(request, residentTok, 'POST', '/vehicles', {
    registrationNumber: number, vehicleType: 'CAR', make: 'Live', model: 'Test', color: 'Grey', flatId,
    submitForApproval: true,
  })
  await page.goto('/society/parking/vehicles?view=pending')
  const row = page.getByText(spaced(number)).or(page.getByText(number)).first()
  await expect(row).toBeVisible()
  const card = page.locator('main tr, main [data-row-card]').filter({ has: row }).first()
  await card.getByRole('button', { name: 'Approve', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Approve vehicle' }).click()
  await expect(page.getByText(/approved/i).first()).toBeVisible()
  await expect(page.getByText(spaced(number)).or(page.getByText(number))).toHaveCount(0)
})

test('approving a pending resident removes it from the queue', async ({ page, request }) => {
  const name = `Live Tenant ${Array.from({ length: 6 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('')}`
  await call(request, residentTok, 'POST', '/residents', {
    name, mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`, countryCode: '+91', flatId,
    occupancy: 'TENANT',
  })
  await page.goto('/society/residents/pending')
  await expect(page.getByText(name)).toBeVisible()
  const card = page.locator('main tr, main [data-row-card]').filter({ hasText: name }).first()
  await card.getByRole('button', { name: /approve/i }).click()
  const confirm = page.getByRole('dialog').getByRole('button', { name: /approve/i })
  if (await confirm.isVisible().catch(() => false)) await confirm.click()
  await expect(page.getByText(name)).toHaveCount(0)
})

test('a pending parking request is approved with a server-picked slot', async ({ page, request }) => {
  // The first test in this file approved a vehicle for this flat.
  const vehicles = await call(request, residentTok, 'GET', '/vehicles?size=100')
  const approved = (vehicles.content ?? vehicles).find((v: { registration: { status: string } }) => v.registration.status === 'APPROVED')
  expect(approved, 'the resident has an approved vehicle').toBeTruthy()
  const created = await call(request, residentTok, 'POST', '/parking/requests', {
    type: 'ADDITIONAL_SLOT', flatId, vehicleId: approved.id, reason: 'Live second car',
  })
  expect(created.status).toBe('PENDING')
  await page.goto(`/society/parking/requests/${created.id}`)
  await expect(page.getByRole('heading', { name: 'Decision' })).toBeVisible()
  await page.getByRole('button', { name: 'Approve' }).click()
  const confirm = page.getByRole('dialog').getByRole('button', { name: /approve/i })
  if (await confirm.isVisible().catch(() => false)) await confirm.click()
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Outcome' })).toBeVisible()
})

test('an office payment uses the server amount and produces a receipt', async ({ page, request }) => {
  test.setTimeout(180_000)
  const guardTok = await token(request, GUARD)
  await call(request, guardTok, 'POST', '/guards/me/duty', { onDuty: true })
  const number = plate()
  const check = await call(request, guardTok, 'POST', '/parking/verifications', { vehicleNumber: number, vehicleType: 'CAR' })
  const rate = check.rates?.[0]
  expect(rate, 'paid parking rates are configured (run the Flutter live parking test once first)').toBeTruthy()
  await call(request, guardTok, 'POST', '/parking/sessions', {
    verificationId: check.verificationId, vehicleNumber: check.vehicleNumber ?? number, entryType: 'PAID', rateId: rate.id,
  })
  // Charges are counted in whole minutes; the first minute is free.
  await page.waitForTimeout(65_000)

  await page.goto('/society/parking/payments')
  await page.getByRole('button', { name: /record office payment/i }).click()
  const finder = page.getByRole('dialog')
  await finder.getByLabel('Vehicle number').fill(number)
  const result = finder.locator('li button').first()
  await expect(result).toBeVisible()
  await result.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/^Computed by the server/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Record and confirm' }).click()
  await expect(page.getByText('Payment confirmed').first()).toBeVisible()
  await page.goto('/society/parking/payments?view=paid')
  await page.getByRole('main').getByRole('link', { name: 'Receipt', exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: /^Receipt / })).toBeVisible()
  await expect(page.getByText('Total paid')).toBeVisible()
})
