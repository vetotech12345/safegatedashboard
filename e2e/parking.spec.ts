import { expect, test, type Page } from '@playwright/test'
import { openFirstRow, signInAsSocietyAdmin } from './helpers.ts'

// Parking screens against the dev server in MOCK mode (fictional data). They exercise the UI and the mock API
// contract, not the live Spring Boot backend.

const PAGES: [string, RegExp][] = [
  ['/society/parking/overview', /parking overview/i],
  ['/society/parking/vehicles', /^vehicles$/i],
  ['/society/parking/vehicles?view=pending', /vehicle approvals/i],
  ['/society/parking/areas', /parking areas & slots/i],
  ['/society/parking/slots', /parking areas & slots/i],
  ['/society/parking/allocations', /allocations & permits/i],
  ['/society/parking/permits', /allocations & permits/i],
  ['/society/parking/requests', /parking requests/i],
  ['/society/parking/visitor-parking', /visitor parking/i],
  ['/society/parking/common', /society & common parking/i],
  ['/society/parking/sessions', /vehicle entry \/ exit/i],
  ['/society/parking/paid', /paid parking/i],
  ['/society/parking/rates', /parking rates/i],
  ['/society/parking/payments', /payments & receipts/i],
  ['/society/parking/reports', /parking reports/i],
  ['/society/parking/settings', /parking settings/i],
]

function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  return errors
}

test.beforeEach(async ({ page }) => {
  await signInAsSocietyAdmin(page)
})

test('every parking page renders without errors or sideways scrolling', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = trackErrors(page)
  for (const [path, heading] of PAGES) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1)
  }
  expect(errors).toEqual([])
})

test('the sidebar groups parking under its own heading', async ({ page, isMobile }) => {
  if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click()
  const parking = page.getByRole('group', { name: 'Parking' })
  // The group starts folded away outside the parking pages, so the sidebar fits without scrolling.
  await expect(parking.getByRole('link', { name: 'Parking overview' })).toHaveCount(0)
  await parking.getByRole('button', { name: 'Parking' }).click()
  await expect(parking.getByRole('link', { name: 'Parking overview' })).toBeVisible()
  await parking.getByRole('link', { name: 'Vehicles' }).click()
  await expect(page).toHaveURL(/\/society\/parking\/vehicles/)
  // Existing entries are still there, and the group stays open on a parking page.
  if (isMobile) {
    // Wait for the new page to render: the drawer closes once the route change commits.
    await expect(page.getByRole('heading', { level: 1, name: /^vehicles$/i })).toBeVisible()
    await page.getByRole('button', { name: 'Open navigation' }).click()
  }
  await expect(parking.getByRole('link', { name: 'Vehicles' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Visitors' })).toBeVisible()
})

test('approving a pending vehicle removes it from the approval queue', async ({ page }) => {
  await page.goto('/society/parking/vehicles?view=pending')
  const plate = page.getByText('MH 12 XY 4321').first()
  await expect(plate).toBeVisible()
  // Exact name: on phones the whole row card is a role=button whose name also contains "Approve".
  await page.getByRole('button', { name: 'Approve', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/approval alone does not let the vehicle in/i)).toBeVisible()
  await dialog.getByRole('button', { name: 'Approve vehicle' }).click()
  await expect(page.getByText(/approved/i).first()).toBeVisible()
  await expect(page.getByText('MH 12 XY 4321')).toHaveCount(0)
})

test('slot layout opens a details panel that separates allocation from occupancy', async ({ page }) => {
  await page.goto('/society/parking/areas')
  await page.getByRole('link', { name: 'Basement 1' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Basement 1' })).toBeVisible()
  await expect(page.getByLabel('Slot legend')).toBeVisible()
  await page.getByRole('button', { name: /^Slot B1-012,/ }).click()
  const panel = page.getByRole('dialog')
  await expect(panel.getByRole('heading', { name: 'Slot B1-012', exact: true })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Allocation' })).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Current occupancy' })).toBeVisible()
  await expect(panel.getByText(/not from sensors/i)).toBeVisible()
})

test('a pending parking request is approved with a server-picked slot', async ({ page }) => {
  await page.goto('/society/parking/requests?type=ADDITIONAL_SLOT')
  await expect(page.getByText('Showing 1–1 of 1')).toBeVisible()
  await openFirstRow(page, '/society/parking/requests/')
  await expect(page.getByRole('heading', { name: 'Decision' })).toBeVisible()
  await page.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Outcome' })).toBeVisible()
})

test('an office payment uses the server amount and produces a receipt', async ({ page }) => {
  await page.goto('/society/parking/payments')
  await page.getByRole('button', { name: /record office payment/i }).click()
  const finder = page.getByRole('dialog')
  // Paid public cars in the mock start with MH; pick the first one with charges outstanding.
  await finder.getByLabel('Vehicle number').fill('MH')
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
