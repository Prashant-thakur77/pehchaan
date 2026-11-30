import { useMemo } from 'react'
import { kolam } from '../lib/kolam'

/**
 * A kolam: one continuous line around a grid of dots. The line uses currentColor and the dots
 * --kolam-dot, so each theme recolours it. With `draw`, the line draws itself once (CSS; skipped
 * under reduced motion).
 */
export function Kolam({ m, n, cell = 100, stroke = 7, dot = 7, draw, className = '' }: {
  m: number
  n: number
  cell?: number
  stroke?: number
  dot?: number
  draw?: boolean
  className?: string
}) {
  const k = useMemo(() => kolam(m, n, cell, cell * 0.45), [m, n, cell])
  return (
    <svg className={`kolam ${draw ? 'draw-in' : ''} ${className}`} viewBox={`0 0 ${k.width} ${k.height}`} aria-hidden focusable="false">
      {k.dots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={dot} className="kolam-dot" />)}
      <path d={k.d} pathLength={1} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className="kolam-line" />
    </svg>
  )
}
