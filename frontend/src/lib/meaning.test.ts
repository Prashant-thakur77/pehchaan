import { describe, expect, it } from 'vitest'
import { meaningOf, PALETTE, PICKABLE } from './meaning'

// WCAG relative luminance and contrast ratio
function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

describe('meaning colours', () => {
  it('starter phrases have fixed icons', () => {
    expect(meaningOf({ id: 'paani' }).icon).toBe('water')
    expect(meaningOf({ id: 'dard' }).icon).toBe('pain')
    expect(meaningOf({ id: 'x1', icon: 'tv' }).icon).toBe('tv')
  })
  it('dark ink text on every meaning colour passes WCAG AA (4.5:1)', () => {
    for (const c of Object.values(PALETTE)) expect(ratio(c, '#17130F')).toBeGreaterThanOrEqual(4.5)
  })
  it('every pickable icon has a colour', () => {
    for (const i of PICKABLE) expect(PALETTE[i]).toBeTruthy()
  })
})
