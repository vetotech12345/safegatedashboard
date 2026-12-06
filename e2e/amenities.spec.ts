import { expect, test } from '@playwright/test'
import { signInAsSocietyAdmin } from './helpers.ts'

// Amenity booking admin in MOCK mode (contract proposed in docs/contracts/amenities.md; fictional data).

const localDate = (daysAhead: number) => {
  const d = new Date(Date.now() + daysAhead * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test.beforeEach(async ({ page }) => {
  await signInAsSocietyAdmin(page)
})

test('an admin adds an amenity and closes it for a day', async ({ page }) => {
  await page.goto('/society/amenities')
  await page.getByRole('button', { name: 'New amenity' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^name/i).fill('Squash court')
  await dialog.getByLabel(/capacity per slot/i).fill('2')
  await dialog.getByLabel(/slot length/i).selectOption('45')
  await expect(dialog.getByText(/21 slots a day/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Add amenity' }).click()
  await expect(page.getByText('Squash court added')).toBeVisible()

  await page.getByText('Squash court', { exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Squash court' })).toBeVisible()
  await page.getByLabel(/^date/i).fill(localDate(20))
  await page.getByLabel(/^reason/i).fill('Floor polishing')
  await page.getByRole('button', { name: 'Close this day' }).click()
  await expect(page.getByRole('list', { name: 'Blackout dates' }).getByText(/Floor polishing/)).toBeVisible()
})

test('approving one of two requests for the same slot blocks the other', async ({ page }) => {
  await page.goto('/society/amenities/bookings')
  await page.getByRole('combobox', { name: 'Amenity' }).selectOption({ label: 'Clubhouse hall' })
  const contested = page.getByRole('button', { name: /^Approve booking for .* at 17:00$/ })
  await expect(contested).toHaveCount(2)
  await expect(contested.nth(0)).toBeEnabled()
  await expect(contested.nth(1)).toBeEnabled()
  await contested.nth(0).click()
  await expect(page.getByText(/^Booking for .* approved$/)).toBeVisible()
  // The approved one leaves the pending queue; the remaining request for that slot can no longer be approved.
  await expect(contested).toHaveCount(1)
  await expect(contested.first()).toBeDisabled()
})

test('a booking is rejected with a reason', async ({ page }) => {
  await page.goto('/society/amenities/bookings')
  await page.getByRole('button', { name: /^Reject booking for/ }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Reject booking' })).toBeDisabled()
  await dialog.getByLabel(/reason/i).fill('Hall needed for a society meeting')
  await dialog.getByRole('button', { name: 'Reject booking' }).click()
  await expect(page.getByText('Booking rejected')).toBeVisible()
  await page.getByRole('tab', { name: 'Rejected' }).click()
  await expect(page.getByText(/Hall needed for a society meeting/).first()).toBeVisible()
})

test('an amenity with bookings can only be deactivated, never deleted', async ({ page }) => {
  await page.goto('/society/amenities')
  await expect(page.getByRole('button', { name: 'Deactivate Clubhouse hall', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Clubhouse hall', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Delete Tennis court', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Deactivate Clubhouse hall', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click()
  await expect(page.getByText('Clubhouse hall deactivated')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Activate Clubhouse hall', exact: true })).toBeVisible()
})
