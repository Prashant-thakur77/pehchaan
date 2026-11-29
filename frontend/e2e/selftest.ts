// End-to-end selftest: the real app in Chromium, with the microphone replaced by WAV files.

import { expect, test } from '@playwright/test'
import { concat, micFile, micPage, setupProfile, silence, spoken, word } from './helpers'

const SAY_AGAIN = 'माफ़ कीजिए, एक बार फिर बोलिए।'

test('voice only: phrase -> read-back -> own haan -> sentence spoken', async ({ request, baseURL }) => {
  await setupProfile(request)
  const mic = micFile('talk-haan', concat(silence(3.2), word('paani', 7), silence(2.2), word('haan', 8), silence(9)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/app')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect(page.locator('.big-sentence-text')).toHaveText('मुझे पानी चाहिए', { timeout: 30_000 })
    const lines = await spoken(page)
    const ask = lines.findIndex((l) => l.includes('आपने कहा: मुझे पानी चाहिए'))
    expect(ask).toBeGreaterThanOrEqual(0)
    expect(lines.indexOf('मुझे पानी चाहिए')).toBeGreaterThan(ask)
    // the Engine panel shows the real numbers of this match
    await expect(page.locator('.engine .align canvas')).toHaveCount(2)
    await expect(page.locator('.engine .dist-bars li').first()).toContainText('paani chahiye')
    expect(await page.locator('.engine .dist-bars li').count()).toBeGreaterThanOrEqual(2)
    await page.screenshot({ path: 'test-results/talk-engine.png', fullPage: true })
  } finally {
    await close()
  }
})

test('voice only: nahi -> second guess; nahi again -> apology, no event', async ({ request, baseURL }) => {
  await setupProfile(request)
  const before = (await (await request.get('/api/events?today=1')).json()).events.length
  const mic = micFile('talk-nahi', concat(silence(3.2), word('paani', 9), silence(2.2), word('nahi', 10), silence(2.2), word('nahi', 11), silence(9)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/app')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect.poll(async () => (await spoken(page)).includes(SAY_AGAIN), { timeout: 30_000 }).toBe(true)
    const lines = await spoken(page)
    expect(lines.some((l) => l.startsWith('क्या आपने कहा:'))).toBe(true)
    expect(lines).not.toContain('मुझे पानी चाहिए')
    expect((await (await request.get('/api/events?today=1')).json()).events.length).toBe(before)
  } finally {
    await close()
  }
})

test('voice only: an unknown sound is refused, not guessed', async ({ request, baseURL }) => {
  await setupProfile(request)
  const mic = micFile('talk-gibberish', concat(silence(3.2), word('gibberish', 12), silence(9)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/app')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect.poll(async () => (await spoken(page)).includes(SAY_AGAIN), { timeout: 30_000 }).toBe(true)
    expect((await spoken(page)).some((l) => l.includes('सही है?'))).toBe(false)
  } finally {
    await close()
  }
})

test('voice only: "galat tha" right after speaking retracts it, and the caregiver sees it', async ({ browser, request, baseURL }) => {
  await setupProfile(request)
  const cg = await browser.newPage({ baseURL })
  await cg.goto('/app/caregiver')
  const mic = micFile('talk-retract', concat(silence(3.2), word('dard', 41), silence(2.2), word('haan', 42), silence(2.4), word('galat', 43), silence(12)))
  const { page, close } = await micPage(mic, baseURL!)
  const answers: string[] = []
  page.on('response', async (r) => {
    if (r.url().includes('/api/confirm') || r.url().endsWith('/api/match')) answers.push(`${Date.now() % 100000} ${(await r.text().catch(() => '')).slice(0, 60)}`)
  })
  try {
    await page.goto('/app')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    try {
      await expect.poll(async () => (await spoken(page)).includes('ठीक है, रद्द कर दिया।'), { timeout: 40_000 }).toBe(true)
    } catch {
      throw new Error(`no retract. spoken: ${JSON.stringify(await spoken(page))} answers: ${JSON.stringify(answers)}`)
    }
    const lines = await spoken(page)
    expect(lines.filter((l) => l === 'मुझे दर्द हो रहा है')).toHaveLength(1) // never spoken twice
    await expect(cg.locator('.alert-card.state-retracted').first()).toContainText('मुझे दर्द हो रहा है', { timeout: 10_000 })
    const today = await (await request.get('/api/events?today=1')).json()
    expect(today.events[0].state).toBe('retracted')
  } finally {
    await close()
    await cg.close()
  }
})

test('voice only: three unknown sounds in a row call the caregiver', async ({ request, baseURL }) => {
  await setupProfile(request)
  const before: number = (await (await request.get('/api/events?today=1')).json()).events.filter((e: { kind: string }) => e.kind === 'help').length
  const g = (s: number) => concat(word('gibberish', s), silence(2.2))
  const mic = micFile('talk-help', concat(silence(3.2), g(51), g(52), g(53), silence(10)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/app')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect.poll(async () => (await spoken(page)).includes('देखभाल करने वाले को बुलाया जा रहा है।'), { timeout: 45_000 }).toBe(true)
    await expect.poll(async () => (await (await request.get('/api/events?today=1')).json()).events.filter((e: { kind: string }) => e.kind === 'help').length)
      .toBe(before + 1)
  } finally {
    await close()
  }
})

test('voice only: Welcome -> Start, then haan and nahi are taught by voice alone', async ({ request, baseURL }) => {
  expect((await request.delete('/api/profile')).ok()).toBe(true)
  const mic = micFile('enrol', concat(silence(3.0), word('haan', 61), silence(2.6)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/app')
    await expect(page).toHaveURL(/\/welcome/)
    await page.getByRole('button', { name: /छोड़ें/ }).click()
    await page.locator('input').first().fill('Test')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect(page).toHaveURL(/\/enroll/)
    // no more taps: the takes are recorded and checked by voice (the looping mic says the same word)
    await expect
      .poll(async () => {
        const ps: { id: string; samples: number }[] = await (await request.get('/api/phrases')).json()
        return ps.find((p) => p.id === 'sys-nahi')?.samples ?? 0
      }, { timeout: 90_000 })
      .toBeGreaterThanOrEqual(1)
    const lines = await spoken(page)
    expect(lines[0]).toBe('नमस्ते। पहले हाँ और नहीं सिखाते हैं। बोलिए: हाँ।')
    expect(lines).toContain('सीख लिया।')
    expect(lines).toContain('अब बोलिए: नहीं।')
  } finally {
    await close()
  }
})
