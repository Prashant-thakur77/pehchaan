import { useMemo, useRef, useState } from 'react'
import { siteBoth, uiLang, type SiteKey, type Vars } from '../i18n'
import { TAUGHT, TODAY, warp } from '../lib/kolam'

const t = (k: SiteKey, vars?: Vars) => {
  const x = siteBoth(k, vars)
  return uiLang() === 'en' ? x.en : x.hi
}

/**
 * The site's hands-on moment: two takes of one word, a grid of dots (how alike each pair of moments
 * is) and the time-warping line through it. The visitor moves a lamp along the line, by drag, slider
 * or arrow keys, and both waveforms light up where they match.
 */
export function DrawTheLine() {
  const { path, cost } = useMemo(() => warp(TAUGHT, TODAY), [])
  const [k, setK] = useState(Math.round(path.length * 0.45))
  const svg = useRef<SVGSVGElement>(null)
  const rows = TAUGHT.length
  const cols = TODAY.length
  const S = 30
  const P = 26
  const W = cols * S + P * 2
  const H = rows * S + P * 2
  const x = (j: number) => P + (j + 0.5) * S
  const y = (i: number) => P + (i + 0.5) * S
  const [ai, bj] = path[k]

  const line = useMemo(() => {
    const pts = path.map(([i, j]) => [x(j), y(i)])
    let d = `M${pts[0][0]} ${pts[0][1]}`
    for (let q = 0; q < pts.length - 1; q++) {
      const p0 = pts[Math.max(q - 1, 0)]
      const p1 = pts[q]
      const p2 = pts[q + 1]
      const p3 = pts[Math.min(q + 2, pts.length - 1)]
      d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`
    }
    return d
  }, [path]) // the grid is fixed, so the line is computed once

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = svg.current
    if (!el || (e.type === 'pointermove' && e.buttons === 0)) return
    const r = el.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const py = ((e.clientY - r.top) / r.height) * H
    let best = 0
    let bd = Infinity
    path.forEach(([i, j], q) => {
      const dd = (x(j) - px) ** 2 + (y(i) - py) ** 2
      if (dd < bd) {
        bd = dd
        best = q
      }
    })
    setK(best)
  }

  const bars = (vals: number[], on: number, label: SiteKey) => (
    <div className="dtl-take">
      <span className="dtl-label">{t(label)}</span>
      <span className="dtl-bars" aria-hidden>
        {vals.map((v, q) => <i key={q} className={q === on ? 'on' : ''} style={{ height: `${Math.round(18 + v * 82)}%` }} />)}
      </span>
    </div>
  )

  return (
    <div className="dtl">
      <div className="dtl-takes">
        {bars(TAUGHT, ai, 'playTaught')}
        {bars(TODAY, bj, 'playToday')}
      </div>
      <svg ref={svg} className="dtl-grid" viewBox={`0 0 ${W} ${H}`} aria-hidden onPointerDown={pick} onPointerMove={pick}>
        {cost.map((row, i) =>
          row.map((c, j) => (
            <circle key={`${i}-${j}`} cx={x(j)} cy={y(i)} r={2 + Math.max(0, 1 - c * 1.6) * 6} className={i === ai || j === bj ? 'cross' : ''} />
          )),
        )}
        <path d={line} className="dtl-line" fill="none" pathLength={1} />
        <g transform={`translate(${x(bj)} ${y(ai)})`} className="dtl-lamp">
          <circle r={34} className="dtl-glow" />
          <circle r={19} />
          <path d="M0 -40 C10 -26 13 -17 9 -9 C6 -2 3 0 0 0 C-3 0 -6 -2 -9 -9 C-13 -17 -10 -26 0 -40 Z" />
        </g>
      </svg>
      <label className="dtl-slider">
        <span className="sr-only">{t('playSlider')}</span>
        <input type="range" min={0} max={path.length - 1} value={k} onChange={(e) => setK(Number(e.target.value))}
          aria-valuetext={t('playAt', { a: ai + 1, b: bj + 1 })} />
      </label>
      <p className="dtl-status" aria-live="polite">{k === path.length - 1 ? t('playDone') : t('playAt', { a: ai + 1, b: bj + 1 })}</p>
    </div>
  )
}
