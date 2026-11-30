// Kolam drawings and the "draw the line" demo, as pure functions (no React here).
//
// A kolam is one continuous line drawn around a grid of dots. Drawn on an m x n grid the way
// people draw it at a doorstep: the line runs diagonally between the dots and turns back at the
// edge, which closes into a single loop whenever m and n share no common factor.

export interface Pt {
  x: number
  y: number
}

export interface KolamShape {
  d: string
  dots: Pt[]
  width: number
  height: number
  /** the points the line turns through, in grid units (useful for tests) */
  turns: Pt[]
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** The line's path through the half-grid, starting on the bottom edge. */
export function kolamTurns(m: number, n: number): Pt[] {
  if (m < 1 || n < 1 || gcd(m, n) !== 1) throw new Error('kolam grid sides must share no factor')
  const W = 2 * m
  const H = 2 * n
  let x = 1
  let y = 0
  let dx = 1
  let dy = 1
  const out: Pt[] = []
  for (let k = 0; k < 8 * m * n + 8; k++) {
    out.push({ x: x / 2, y: y / 2 })
    let nx = x + dx
    let ny = y + dy
    if (nx < 0 || nx > W) {
      dx = -dx
      nx = x + dx
    }
    if (ny < 0 || ny > H) {
      dy = -dy
      ny = y + dy
    }
    x = nx
    y = ny
    if (x === 1 && y === 0) break
  }
  return out
}

/** A closed smooth path (Catmull-Rom through the turns), with loops pushed out at the edges. */
export function kolam(m: number, n: number, cell = 100, pad = 40, bulge = 0.18): KolamShape {
  const turns = kolamTurns(m, n)
  const P = turns.map(({ x, y }) => ({
    x: pad + (x + (x === 0 ? -bulge : x === m ? bulge : 0)) * cell,
    y: pad + (y + (y === 0 ? -bulge : y === n ? bulge : 0)) * cell,
  }))
  const N = P.length
  const f = (v: number) => v.toFixed(1)
  let d = `M${f(P[0].x)} ${f(P[0].y)}`
  for (let i = 0; i < N; i++) {
    const p0 = P[(i - 1 + N) % N]
    const p1 = P[i]
    const p2 = P[(i + 1) % N]
    const p3 = P[(i + 2) % N]
    d += ` C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`
  }
  const dots: Pt[] = []
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) dots.push({ x: pad + (i + 0.5) * cell, y: pad + (j + 0.5) * cell })
  return { d: `${d} Z`, dots, width: m * cell + 2 * pad, height: n * cell + 2 * pad, turns }
}

/* ---------------- the "draw the line" demo: two takes of one word, lined up ---------------- */

/** Loudness of one made-up take of "paa-ni": two syllables, the first long. `stretch` slows parts of it. */
export function take(frames: number, shape: (t: number) => number): number[] {
  return Array.from({ length: frames }, (_, i) => shape(i / (frames - 1)))
}

const bump = (t: number, c: number, w: number) => Math.exp(-(((t - c) / w) ** 2))

/** The taught recording: even pace. */
export const TAUGHT = take(16, (t) => 0.15 + 0.85 * bump(t, 0.3, 0.17) + 0.6 * bump(t, 0.75, 0.1))

/** Said today: slower start, a pause, a quick end (the same word). */
export const TODAY = take(24, (t) => 0.12 + 0.85 * bump(t, 0.38, 0.22) + 0.04 * bump(t, 0.6, 0.05) + 0.6 * bump(t, 0.86, 0.07))

/** Dynamic time warping: the cheapest path through the grid of differences. Returns the path, start to end. */
export function warp(a: number[], b: number[]): { path: [number, number][]; cost: number[][] } {
  const n = a.length
  const m = b.length
  const D: number[][] = Array.from({ length: n }, () => Array(m).fill(Infinity))
  const cost = a.map((x) => b.map((y) => Math.abs(x - y)))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const best = i === 0 && j === 0 ? 0 : Math.min(i > 0 ? D[i - 1][j] : Infinity, j > 0 ? D[i][j - 1] : Infinity, i > 0 && j > 0 ? D[i - 1][j - 1] : Infinity)
      D[i][j] = cost[i][j] + best
    }
  const path: [number, number][] = [[n - 1, m - 1]]
  let i = n - 1
  let j = m - 1
  while (i > 0 || j > 0) {
    const opts: [number, number, number][] = []
    if (i > 0 && j > 0) opts.push([D[i - 1][j - 1], i - 1, j - 1])
    if (i > 0) opts.push([D[i - 1][j], i - 1, j])
    if (j > 0) opts.push([D[i][j - 1], i, j - 1])
    opts.sort((p, q) => p[0] - q[0])
    ;[, i, j] = opts[0]
    path.push([i, j])
  }
  return { path: path.reverse(), cost }
}
