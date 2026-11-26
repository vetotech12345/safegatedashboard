/** Serves the production build with the production CSP and checks nothing is blocked (run after `npm run build`). */
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: http://localhost:8080; connect-src 'self' http://localhost:8080; frame-ancestors 'none'; base-uri 'self'"

test('production build runs under the strict CSP', async ({ page }) => {
  const dist = path.resolve('dist')
  const server = http.createServer((req, res) => {
    let file = path.join(dist, decodeURIComponent((req.url ?? '/').split('?')[0]))
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html'
    res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': CSP })
    fs.createReadStream(file).pipe(res)
  }).listen(5000)
  const violations: string[] = []
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text()) })
  try {
    await page.goto('http://localhost:5000/login')
    await page.getByLabel('Mobile number').fill('9876500100')
    await page.getByRole('button', { name: /send code/i }).click()
    await page.getByLabel('Verification code').fill('123456')
    await page.waitForURL(/\/society\/dashboard/)
    await expect(page.getByRole('main')).toBeVisible()
  } finally {
    server.close()
  }
  expect(violations).toEqual([])
})
