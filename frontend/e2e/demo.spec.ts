// Judges on a remote machine get no microphone: the bundled samples must still run the whole flow.

import { expect, test } from '@playwright/test'
import { closeOpenAlerts, fakeSpeech, spoken } from './helpers'

test.use({ permissions: [] })

test('no mic: banner shows, and a demo sample runs match -> read-back -> haan -> sentence -> caregiver alert', async ({ browser, request, baseURL }) => {
  expect((await request.post('/api/demo/reset')).ok()).toBe(true)
  await closeOpenAlerts(request)
  const cg = await browser.newPage({ baseURL })
  await cg.goto('/app/caregiver')

  const ctx = await browser.newContext({ baseURL, permissions: [] })
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    // what a judge sees on http://<server-ip>:3000: no mediaDevices at all
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
  })
  await fakeSpeech(page)
  await page.goto('/app')
  await expect(page.locator('.tour')).toBeVisible()
  await page.locator('[data-clip="dard"]').click()
  await expect(page.locator('.mic-banner')).toContainText('Microphone not available here')
  await expect(page.locator('.big-sentence-text')).toHaveText('मुझे दर्द हो रहा है', { timeout: 30_000 })
  // the try-it rail has walked through listen, match, ask and yes, and now shows the sentence being said
  await expect(page.locator('.tour-rail li.done')).toHaveCount(4)
  await expect(page.locator('.tour-rail li.now')).toContainText('बोलना')
  const lines = await spoken(page)
  expect(lines.some((l) => l.includes('आपने कहा: मुझे दर्द हो रहा है'))).toBe(true)
  await expect(cg.locator('.alert-card.urgent').first()).toContainText('मुझे दर्द हो रहा है', { timeout: 10_000 })

  // the "nahi" demo asks about another guess and never acts
  const before = (await (await request.get('/api/events?today=1')).json()).events.length
  await expect(page.locator('[data-clip="paani-nahi"]')).toBeEnabled({ timeout: 15_000 })
  await page.locator('[data-clip="paani-nahi"]').click()
  await expect.poll(async () => (await spoken(page)).filter((l) => l.includes('पानी चाहिए')).length, { timeout: 20_000 }).toBeGreaterThan(0)
  await page.waitForTimeout(4000)
  expect((await spoken(page)).includes('मुझे पानी चाहिए')).toBe(false)
  expect((await (await request.get('/api/events?today=1')).json()).events.length).toBe(before)

  // a phrase that was never taught is refused
  await expect(page.locator('[data-clip="unknown"]')).toBeEnabled({ timeout: 15_000 })
  await page.locator('[data-clip="unknown"]').click()
  await expect.poll(async () => (await spoken(page)).filter((l) => l === 'माफ़ कीजिए, एक बार फिर बोलिए।').length, { timeout: 20_000 }).toBeGreaterThan(0)
  await ctx.close()
  await cg.close()
})

test('no mic: the retract demo cancels the alert', async ({ browser, request, baseURL }) => {
  expect((await request.post('/api/demo/reset')).ok()).toBe(true)
  const ctx = await browser.newContext({ baseURL, permissions: [] })
  const page = await ctx.newPage()
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }))
  await fakeSpeech(page)
  await page.goto('/app')
  await page.locator('[data-clip="dard-galat"]').click()
  await expect.poll(async () => (await spoken(page)).includes('ठीक है, रद्द कर दिया।'), { timeout: 30_000 }).toBe(true)
  const today = await (await request.get('/api/events?today=1')).json()
  expect(today.events[0].state).toBe('retracted')
  await ctx.close()
})

test('lab replays every held-out clip through the real matcher', async ({ page, request }) => {
  expect((await request.post('/api/demo/reset')).ok()).toBe(true)
  await page.goto('/app/lab')
  await page.getByRole('button', { name: /सब चलाएँ/ }).click()
  await expect(page.locator('.lab-table tbody tr')).toHaveCount(7, { timeout: 30_000 })
  // every taught phrase is ranked first (the never-taught clip is covered by the reject numbers)
  expect(await page.locator('.lab-table tr.ok').count()).toBeGreaterThanOrEqual(6)
})
