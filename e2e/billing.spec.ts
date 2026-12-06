import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { signInAsSocietyAdmin } from './helpers.ts'

// Maintenance billing in MOCK mode (contract proposed in docs/contracts/billing.md; fictional data).

test.beforeEach(async ({ page }) => {
  await signInAsSocietyAdmin(page)
})

test('a month is previewed, generated, and cannot be generated twice', async ({ page }) => {
  await page.goto('/society/billing/generate')
  await page.getByRole('button', { name: 'Preview' }).click()
  const create = page.getByRole('button', { name: /^Create \d+ bills$/ })
  await expect(create).toBeVisible()
  const count = Number((await create.textContent())!.match(/\d+/)![0])
  expect(count).toBeGreaterThan(0)
  await create.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Create bills' }).click()
  await expect(page.getByText(new RegExp(`: ${count} bills created$`))).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByText(/Every flat already has a bill for .+\. Generating again creates nothing\./)).toBeVisible()
  await expect(create).toHaveCount(0)
})

test('a partial payment is recorded against an unpaid bill', async ({ page }) => {
  await page.goto('/society/billing?status=UNPAID')
  await page.getByRole('button', { name: /^Record payment for / }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^amount/i).fill('1000')
  await expect(dialog.getByText(/Still due after this payment: ₹/)).toBeVisible()
  await dialog.getByLabel(/^mode/i).selectOption('UPI')
  await dialog.getByLabel(/^reference/i).fill('UPI/E2E/1')
  await dialog.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByText(/^Payment recorded · ₹[\d,]+\.\d{2} still due$/)).toBeVisible()
})

test('the defaulters report shows ageing buckets and downloads as CSV', async ({ page }) => {
  await page.goto('/society/billing/defaulters')
  await expect(page.getByRole('region', { name: 'Overdue totals' })).toContainText('Over 90 days')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()])
  expect(download.suggestedFilename()).toMatch(/^maintenance-defaulters-\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = (await readFile((await download.path())!, 'utf8')).replace(/^﻿/, '')
  const lines = csv.split('\r\n')
  expect(lines[0]).toBe('Flat,Overdue bills,Oldest due date,0–30 days (INR),31–60 days (INR),61–90 days (INR),Over 90 days (INR),Total overdue (INR)')
  expect(lines.length).toBeGreaterThan(1)
  expect(lines[1].split(',')[7]).toMatch(/^\d+\.\d{2}$/)
})
