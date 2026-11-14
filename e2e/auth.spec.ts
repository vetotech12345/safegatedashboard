import { expect, test } from '@playwright/test'
import { ACCOUNTS, signIn, signInAsSocietyAdmin } from './helpers.ts'

test('society admin signs in with OTP, keeps the session on reload, and signs out', async ({ page }) => {
  await signInAsSocietyAdmin(page)
  await expect(page.getByTestId('mock-mode-badge').first()).toBeAttached()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Greenwood Residency' })).toBeVisible()

  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.goto('/society/dashboard')
  await expect(page).toHaveURL(/\/login/)
})

test('super admin lands on the platform dashboard', async ({ page }) => {
  await signIn(page, ACCOUNTS.superAdmin)
  await expect(page).toHaveURL(/\/admin\/dashboard/)
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible()
})

test('residents are turned away with a clear message', async ({ page }) => {
  await signIn(page, ACCOUNTS.resident)
  await expect(page.getByText(/this dashboard is for administrators/i)).toBeVisible()
  await page.goto('/society/dashboard')
  await expect(page).toHaveURL(/\/login/)
})

test('society admins cannot open platform pages', async ({ page }) => {
  await signInAsSocietyAdmin(page)
  await page.goto('/admin/societies')
  await expect(page.getByRole('heading', { name: /don't have access to this page/i })).toBeVisible()
})
