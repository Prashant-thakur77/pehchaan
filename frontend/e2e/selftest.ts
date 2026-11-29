// End-to-end selftest: the real app in Chromium, with the microphone replaced by WAV files.

import { expect, test } from '@playwright/test'
import { concat, micFile, micPage, setupProfile, silence, spoken, word } from './helpers'

const SAY_AGAIN = 'माफ़ कीजिए, एक बार फिर बोलिए।'

test('voice only: phrase -> read-back -> own haan -> sentence spoken', async ({ request, baseURL }) => {
  await setupProfile(request)
  const mic = micFile('talk-haan', concat(silence(3.2), word('paani', 7), silence(1.6), word('haan', 8), silence(9)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect(page.locator('.big-sentence-text')).toHaveText('मुझे पानी चाहिए', { timeout: 30_000 })
    const lines = await spoken(page)
    const ask = lines.findIndex((l) => l.includes('आपने कहा: मुझे पानी चाहिए'))
    expect(ask).toBeGreaterThanOrEqual(0)
    expect(lines.indexOf('मुझे पानी चाहिए')).toBeGreaterThan(ask)
  } finally {
    await close()
  }
})

test('voice only: nahi -> second guess; nahi again -> apology, no event', async ({ request, baseURL }) => {
  await setupProfile(request)
  const before = (await (await request.get('/api/events?today=1')).json()).events.length
  const mic = micFile('talk-nahi', concat(silence(3.2), word('paani', 9), silence(1.6), word('nahi', 10), silence(1.6), word('nahi', 11), silence(9)))
  const { page, close } = await micPage(mic, baseURL!)
  try {
    await page.goto('/')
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
    await page.goto('/')
    await page.getByRole('button', { name: /शुरू करें/ }).click()
    await expect.poll(async () => (await spoken(page)).includes(SAY_AGAIN), { timeout: 30_000 }).toBe(true)
    expect((await spoken(page)).some((l) => l.includes('सही है?'))).toBe(false)
  } finally {
    await close()
  }
})
