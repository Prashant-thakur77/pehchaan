import { expect, test } from '@playwright/test'
import { setupProfile } from './helpers'

test('phrases: toggle urgent, edit, delete; system phrases cannot be deleted', async ({ page, request }) => {
  await setupProfile(request, ['sys-haan', 'sys-nahi', 'paani', 'dard'])
  const name = `khidki kholo ${Date.now() % 100000}`
  const { id } = await (await request.post('/api/phrases', { data: { text: name, sentence: 'Khidki khol dijiye' } })).json()
  await page.goto('/app/phrases')
  const tv = page.locator('.phrase-card', { hasText: name })
  await expect(tv).toBeVisible()
  await tv.getByRole('button', { name: /सामान्य/ }).click()
  await expect(tv.getByRole('button', { name: /ज़रूरी/ })).toBeVisible()
  const phrases = await (await request.get('/api/phrases')).json()
  expect(phrases.find((p: { id: string }) => p.id === id).urgent).toBe(true)

  await tv.getByRole('button', { name: /बदलें/ }).click()
  await page.getByRole('dialog').locator('input').first().fill('Khidki band')
  await page.getByRole('dialog').getByRole('button', { name: /सहेजें/ }).click()
  await expect(page.locator('.phrase-card', { hasText: 'Khidki band' })).toBeVisible()

  page.once('dialog', (d) => void d.accept())
  await page.locator('.phrase-card', { hasText: 'Khidki band' }).getByRole('button', { name: /हटाएँ/ }).click()
  await expect(page.locator('.phrase-card', { hasText: 'Khidki band' })).toHaveCount(0)

  const haan = page.locator('.phrase-card.system', { hasText: 'हाँ' })
  await expect(haan).toBeVisible()
  await expect(haan.getByRole('button', { name: /हटाएँ/ })).toHaveCount(0)
  const paani = page.locator('.phrase-card').filter({ has: page.locator('.phrase-text', { hasText: /^paani chahiye$/ }) })
  await expect(paani).toContainText('3 रिकॉर्डिंग')
})
