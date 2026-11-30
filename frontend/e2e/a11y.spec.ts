// Automated accessibility audit (WCAG 2.1 A + AA rules from axe-core) on every screen, phone and desktop.

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const SCREENS = ['/', '/how', '/safety', '/results', '/families', '/faq', '/no-such-page', '/app', '/app/enroll', '/app/caregiver', '/app/phrases', '/app/proof', '/app/lab', '/app/debug', '/app/welcome']

for (const width of [360, 1440]) {
  test(`no WCAG A/AA violations at ${width}px`, async ({ page, request }) => {
    await request.post('/api/demo/reset')
    await page.setViewportSize({ width, height: 900 })
    const found: string[] = []
    for (const path of SCREENS) {
      await page.goto(path)
      await page.waitForTimeout(700)
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      for (const v of r.violations) found.push(`${path}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`)
    }
    expect(found, found.join('\n')).toEqual([])
  })
}
