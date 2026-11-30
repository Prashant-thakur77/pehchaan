import { describe, expect, it } from 'vitest'
import { TAUGHT, TODAY, kolam, kolamTurns, warp } from './kolam'

describe('kolam', () => {
  it('draws one closed line that never touches a dot', () => {
    for (const [m, n] of [[5, 4], [4, 3], [7, 4], [9, 1]]) {
      const turns = kolamTurns(m, n)
      // every turn sits halfway between dots: x + y is never a whole number plus a half-dot centre
      for (const p of turns) expect((p.x + p.y) % 1).toBeCloseTo(0.5)
      // one loop passes every gap between neighbouring dots (crossings twice), then returns to its start
      const seen = new Set(turns.map((p) => `${p.x},${p.y}`))
      expect(seen.size).toBe(2 * m * n + m + n)
      const last = turns[turns.length - 1]
      expect(Math.abs(last.x - turns[0].x) + Math.abs(last.y - turns[0].y)).toBeCloseTo(1)
    }
  })

  it('refuses a grid that would make several loops', () => {
    expect(() => kolamTurns(4, 2)).toThrow()
  })

  it('places one dot per cell and a closed path', () => {
    const k = kolam(5, 4, 100, 40)
    expect(k.dots).toHaveLength(20)
    expect(k.d.endsWith('Z')).toBe(true)
    expect(k.width).toBe(580)
  })
})

describe('draw the line (time warping)', () => {
  it('lines two takes of one word up from start to end, never going back', () => {
    const { path } = warp(TAUGHT, TODAY)
    expect(path[0]).toEqual([0, 0])
    expect(path[path.length - 1]).toEqual([TAUGHT.length - 1, TODAY.length - 1])
    for (let k = 1; k < path.length; k++) {
      expect(path[k][0] - path[k - 1][0]).toBeGreaterThanOrEqual(0)
      expect(path[k][1] - path[k - 1][1]).toBeGreaterThanOrEqual(0)
    }
  })

  it('matches the loud parts of both takes to each other', () => {
    const { path } = warp(TAUGHT, TODAY)
    const peakA = TAUGHT.indexOf(Math.max(...TAUGHT))
    const peakB = TODAY.indexOf(Math.max(...TODAY))
    const at = path.filter(([i]) => i === peakA).map(([, j]) => j)
    expect(Math.min(...at.map((j) => Math.abs(j - peakB)))).toBeLessThanOrEqual(2)
  })
})
