import { describe, expect, it } from 'vitest'
import { delayFor, jitteredBackoff } from './ws'

describe('reconnect backoff', () => {
  it('starts between 1 and 5 s and never exceeds 10 s', () => {
    for (const r of [0, 0.25, 0.5, 0.999]) {
      const b = jitteredBackoff(() => r)
      expect(b.minMs).toBeGreaterThanOrEqual(1000)
      expect(b.minMs).toBeLessThanOrEqual(5000)
      expect(delayFor(1, b)).toBe(b.minMs)
      for (let a = 1; a < 40; a++) {
        expect(delayFor(a, b)).toBeLessThanOrEqual(10000)
        expect(delayFor(a + 1, b)).toBeGreaterThanOrEqual(delayFor(a, b))
      }
    }
  })

  it('no wait before the first attempt', () => {
    expect(delayFor(0, jitteredBackoff())).toBe(0)
  })
})
