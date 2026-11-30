// The website: every page opens from the header, the day/night look follows the device until
// chosen and is remembered, the phone menu traps focus and closes on Esc, and the night look
// passes the same accessibility audit as the day look.

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const PAGES: [string, RegExp][] = [
  ['/how', /कैसे सुनती है/],
  ['/safety', /बिना कुछ नहीं होता/],
  ['/results', /नतीजे, जैसे हैं/],
  ['/families', /परिवारों, देखभाल/],
  ['/faq', /अच्छे सवाल/],
]

test('every page opens from the header and has its own title', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1').first()).toContainText('अपने ढंग से')
  for (const [path, title] of PAGES) {
    await page.locator('.head-nav').locator(`a[href="${path}"]`).click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(page.locator('h1').first()).toContainText(title)
  }
  await page.goto('/no-such-page')
  await expect(page.locator('h1').first()).toContainText('कोई बिंदु नहीं')
  await page.getByRole('link', { name: /होम पेज पर जाएँ/ }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('the look follows the device, then remembers the visitor’s choice', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark' })
  const page = await ctx.newPage()
  await page.goto('/')
  const site = page.locator('.site')
  await expect(site).toHaveAttribute('data-theme', 'night')
  await page.getByRole('button', { name: /दिन वाला रंग/ }).click()
  await expect(site).toHaveAttribute('data-theme', 'day')
  await page.reload()
  await expect(site).toHaveAttribute('data-theme', 'day')
  await page.getByRole('button', { name: /रात वाला रंग/ }).click()
  await expect(site).toHaveAttribute('data-theme', 'night')
  await ctx.close()
})

test('phone menu: opens, keeps focus inside, closes on Esc', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const btn = page.locator('.menu-btn')
  await btn.click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('.menu-sheet'))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await btn.click()
  await sheet.getByRole('link', { name: /सुरक्षा/ }).click()
  await expect(page).toHaveURL(/\/safety$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('draw the line: the slider moves the lamp and says which parts match', async ({ page }) => {
  await page.goto('/')
  const slider = page.locator('.dtl-slider input')
  await slider.scrollIntoViewIfNeeded()
  await slider.focus()
  const before = await page.locator('.dtl-status').textContent()
  await page.keyboard.press('End')
  await expect(page.locator('.dtl-status')).not.toHaveText(before ?? '')
  await expect(page.locator('.dtl-status')).toContainText('फिर भी मिल गया')
})

test('night look: no WCAG A/AA violations on the website pages', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark' })
  const page = await ctx.newPage()
  const found: string[] = []
  for (const path of ['/', ...PAGES.map(([p]) => p)]) {
    await page.goto(path)
    await page.waitForTimeout(900)
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    for (const v of r.violations) found.push(`${path}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`)
  }
  expect(found, found.join('\n')).toEqual([])
  await ctx.close()
})
