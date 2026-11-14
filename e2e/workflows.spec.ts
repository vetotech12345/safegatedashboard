import { expect, test } from '@playwright/test'
import { openFirstRow, signInAsSocietyAdmin } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signInAsSocietyAdmin(page)
})

test('visitor details are read-only and show approval and movement separately', async ({ page }) => {
  await page.goto('/society/visitors?view=inside')
  await expect(page.getByText('Inside').first()).toBeVisible()
  await openFirstRow(page, '/society/visitors/')
  await expect(page).toHaveURL(/\/society\/visitors\/[0-9a-f-]+/)
  await expect(page.getByText('Read-only for administrators')).toBeVisible()
  await expect(page.getByText('Approval', { exact: true })).toBeVisible()
  await expect(page.getByText('Movement', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /approve/i })).toHaveCount(0)
})

test('approving a pending resident removes it from the queue', async ({ page }) => {
  await page.goto('/society/residents/pending')
  await expect(page.getByText('Rohan Gupta')).toBeVisible()
  const approve = page.getByRole('button', { name: /approve/i }).first()
  await approve.click()
  await expect(page.getByText('Rohan Gupta')).toHaveCount(0)
})

test('complaint moves through the workflow', async ({ page }) => {
  await page.goto('/society/complaints?status=OPEN')
  await openFirstRow(page, '/society/complaints/')
  await page.getByRole('button', { name: 'Start work' }).click()
  await page.getByRole('dialog').getByLabel(/remarks/i).fill('Technician assigned')
  await page.getByRole('dialog').getByRole('button', { name: 'Start work' }).click()
  await expect(page.getByRole('button', { name: 'Mark resolved' })).toBeVisible()
  await expect(page.getByText('Technician assigned').first()).toBeVisible()
})

test('notice is created as a draft and then published', async ({ page }) => {
  await page.goto('/society/notices/new')
  await page.getByLabel(/^title/i).fill('Garden maintenance')
  await page.getByLabel(/^message/i).fill('The garden will be closed on Monday morning for maintenance.')
  await page.getByRole('button', { name: /save as draft/i }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Garden maintenance' })).toBeVisible()
  await page.getByRole('button', { name: 'Publish' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Published', { exact: true }).first()).toBeVisible()
})
