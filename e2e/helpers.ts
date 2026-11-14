import { expect, type Page } from '@playwright/test'

// E2E tests run against the dev server in MOCK mode (fictional data, no backend).
export const ACCOUNTS = {
  superAdmin: '9876500000',
  societyAdmin: '9876500100',
  resident: '9876543210',
}

export async function signIn(page: Page, mobile: string) {
  await page.goto('/login')
  await page.getByLabel('Mobile number').fill(mobile)
  await page.getByRole('button', { name: /send code/i }).click()
  await page.getByLabel('Verification code').fill('123456')
}

export async function signInAsSocietyAdmin(page: Page) {
  await signIn(page, ACCOUNTS.societyAdmin)
  await expect(page).toHaveURL(/\/society\/dashboard/)
  await expect(page.getByRole('heading', { name: 'Greenwood Residency' })).toBeVisible()
}

/** Opens the first row of a list: a link in the desktop table, a tappable card on phones. */
export async function openFirstRow(page: Page, hrefPart: string) {
  const link = page.locator(`main table a[href*="${hrefPart}"]`).first()
  const card = page.locator('main [data-row-card]').first()
  // Wait until the list has loaded (either form) before choosing; a one-shot check races the data request.
  await expect(link.or(card).first()).toBeVisible()
  if (await link.isVisible()) await link.click()
  else await card.click()
}
