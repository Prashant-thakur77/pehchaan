import { useEffect, useMemo, useRef } from 'react'

/**
 * The website's signature: an unclear sound (an uneven wave) runs into the voice pill and comes out
 * as clear sentences flowing along a curve. The text drifts slowly; it stands still under reduced
 * motion and while off screen. Decorative: the same sentences are written out in the page text.
 */
export function SoundRibbon({ sentences, yes }: { sentences: string[]; yes: string }) {
  const textRef = useRef<SVGTextPathElement>(null)
  const wrap = useRef<SVGSVGElement>(null)
  const line = useMemo(() => sentences.join('   ·   ') + '   ·   ', [sentences])

  // the unclear sound: a wave whose height and pace wander
  const wave = useMemo(() => {
    let d = 'M0 150'
    for (let x = 0; x <= 470; x += 6) {
      const amp = 10 + 26 * Math.abs(Math.sin(x / 61) * Math.cos(x / 23))
      const y = 150 - (x / 470) * 22 + Math.sin(x / 9 + Math.sin(x / 37) * 2) * amp
      d += ` L${x} ${y.toFixed(1)}`
    }
    return d
  }, [])

  useEffect(() => {
    const el = textRef.current
    const svg = wrap.current
    if (!el || !svg) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let off = 0
    let raf = 0
    let visible = true
    let last = performance.now()
    const len = (el.parentNode as SVGTextElement | null)?.getComputedTextLength?.() ?? 2000
    const half = len / 2
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
    })
    io.observe(svg)
    const tick = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      if (visible) {
        off = (off + dt * 0.035) % half
        el.setAttribute('startOffset', `${-off}`)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [line])

  return (
    <svg ref={wrap} className="ribbon" viewBox="0 0 1200 240" aria-hidden focusable="false" preserveAspectRatio="xMidYMid meet">
      <path d={wave} className="ribbon-wave" fill="none" />
      <path id="ribbon-path" d="M700 128 C 820 40, 940 230, 1060 130 S 1180 60, 1260 110" fill="none" className="ribbon-track" />
      <text className="ribbon-text">
        <textPath ref={textRef} href="#ribbon-path" startOffset="0">{line + line}</textPath>
      </text>
      <g className="ribbon-pill" transform="translate(470 96)">
        <rect width="230" height="64" rx="32" />
        {Array.from({ length: 11 }, (_, i) => {
          const h = [14, 26, 38, 22, 44, 30, 40, 18, 32, 24, 12][i]
          return <rect key={i} className="ribbon-bar" x={56 + i * 11} y={32 - h / 2} width="5" height={h} rx="2.5" style={{ animationDelay: `${(i % 5) * 120}ms` }} />
        })}
        <path className="ribbon-flame" d="M30 14 C38 24 41 31 38 38 C36 44 33 46 30 46 C27 46 24 44 22 38 C19 31 22 24 30 14 Z" />
      </g>
      <g className="ribbon-chip" transform="translate(520 40)">
        <rect width="130" height="40" rx="20" />
        <text x="65" y="26" textAnchor="middle">{yes} ✓</text>
      </g>
    </svg>
  )
}
