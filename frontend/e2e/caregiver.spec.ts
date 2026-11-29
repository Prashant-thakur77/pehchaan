// Caregiver alerts end to end: an urgent phrase confirmed by voice reaches the caregiver screen.

import { expect, test } from '@playwright/test'
import { concat, micFile, micPage, setupProfile, silence, wavBytes, word } from './helpers'

const clip = (name: string, seed: number) => ({
  name: 'a.wav',
  mimeType: 'audio/wav',
  buffer: wavBytes(concat(silence(0.3), word(name, seed), silence(0.3))),
})

test('urgent phrase + haan -> red alert; ack in one tab shows in the other; replay on reopen', async ({ browser, request, baseURL }) => {
  await setupProfile(request)
  const ctx = await browser.newContext({ baseURL })
  const tabA = await ctx.newPage()
  const tabB = await ctx.newPage()
  await tabA.goto('/app/caregiver')
  await tabB.goto('/app/caregiver')

  const mic = micFile('talk-dard', concat(silence(3.2), word('dard', 21), silence(2.2), word('haan', 22), silence(9)))
  const talk = await micPage(mic, baseURL!)
  try {
    await talk.page.goto('/app')
    await talk.page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect(talk.page.locator('.big-sentence-text')).toHaveText('मुझे दर्द हो रहा है', { timeout: 30_000 })
  } finally {
    await talk.close()
  }

  const cardA = tabA.locator('.alert-card.urgent.state-open').first()
  await expect(cardA).toContainText('मुझे दर्द हो रहा है', { timeout: 10_000 })
  await expect(tabB.locator('.alert-card.urgent.state-open').first()).toBeVisible()

  await cardA.getByRole('button', { name: /हो गया/ }).click()
  await expect(tabB.locator('.alert-card.state-acked').first()).toBeVisible({ timeout: 10_000 })

  // a help alert sent while the caregiver screen is closed is replayed when it opens again
  await tabB.close()
  await tabA.close()
  const help = await (await request.post('/api/events/help')).json()
  expect(help.alert_id).toBeGreaterThan(0)
  const tabC = await ctx.newPage()
  await tabC.goto('/app/caregiver')
  await expect(tabC.locator('.alert-card').first()).toContainText('मदद चाहिए', { timeout: 10_000 })
  await ctx.close()
})

test('an unacked urgent alert escalates to a full red screen', async ({ page, request }) => {
  test.setTimeout(60_000)
  await setupProfile(request, ['sys-haan', 'sys-nahi', 'dard', 'paani'])
  await page.goto('/app/caregiver')
  // the event endpoint refuses without a haan token, so go through match + confirm like the app does
  const m = await (await request.post('/api/match', { multipart: { audio: clip('dard', 31) } })).json()
  const c = await (await request.post('/api/confirm', {
    multipart: { audio: clip('haan', 32), utterance_id: m.utterance_id, phrase_id: 'dard' },
  })).json()
  expect(c.answer).toBe('haan')
  const ev = await request.post('/api/events', {
    data: { phrase_id: 'dard', utterance_id: m.utterance_id, source: 'voice', confirm_token: c.token },
  })
  expect(ev.ok()).toBe(true)
  await expect(page.locator('.escalation')).toBeVisible({ timeout: 35_000 })
  await page.locator('.escalation').getByRole('button', { name: /हो गया/ }).click()
  await expect(page.locator('.escalation')).toHaveCount(0)
})

test('caregiver connection drops: red banner, then the missed alert is replayed on reconnect', async ({ browser, request, baseURL }) => {
  await setupProfile(request, ['sys-haan', 'sys-nahi', 'paani', 'dard'])
  const ctx = await browser.newContext({ baseURL })
  const page = await ctx.newPage()
  await page.goto('/app/caregiver')
  await expect(page.locator('.banner.red')).toHaveCount(0, { timeout: 10_000 })
  await ctx.setOffline(true)
  await expect(page.locator('.banner.red').first()).toBeVisible({ timeout: 15_000 })
  const help = await (await request.post('/api/events/help')).json()
  await ctx.setOffline(false)
  await expect(page.locator('.alert-card').first()).toContainText('मदद चाहिए', { timeout: 30_000 })
  await expect(page.locator(`.alert-card`).first()).toBeVisible()
  expect(help.alert_id).toBeGreaterThan(0)
  await ctx.close()
})
