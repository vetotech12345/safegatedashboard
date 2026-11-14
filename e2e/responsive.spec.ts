import { expect, test } from '@playwright/test'
import { signInAsSocietyAdmin } from './helpers.ts'

test('navigation adapts to the screen size', async ({ page, isMobile }) => {
  await signInAsSocietyAdmin(page)
  const sidebarLink = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Visitors' })
  if (isMobile) {
    await expect(sidebarLink).toBeHidden()
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(sidebarLink).toBeVisible()
    await sidebarLink.click()
    await expect(page).toHaveURL(/\/society\/visitors/)
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
    await expect(sidebarLink).toBeHidden()
  } else {
    await expect(sidebarLink).toBeVisible()
    await sidebarLink.click()
    await expect(page).toHaveURL(/\/society\/visitors/)
  }
})

test('pages never scroll sideways', async ({ page }) => {
  await signInAsSocietyAdmin(page)
  for (const path of ['/society/dashboard', '/society/residents', '/society/visitors', '/society/complaints', '/society/reports']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(1)
  }
})
