import { useEffect, useMemo, useRef, useState } from 'react'
import { kolam } from '../lib/kolam'

/**
 * The website's signature, drawn as a kolam: the person's unclear sound is an uneven kolam line
 * around dots; it runs into the voice pill, closes into a small "haan" loop, and comes out as one
 * smooth marigold line carrying the clear sentences. The sentences drift slowly along it; they stand
 * still under reduced motion and while off screen. Decorative: the same sentences are in the page text.
 */
export function SoundRibbon({ sentences, yes }: { sentences: string[]; yes: string }) {
  const textRef = useRef<SVGTextPathElement>(null)
  const wrap = useRef<SVGSVGElement>(null)
  const line = useMemo(() => sentences.join('   ·   ') + '   ·   ', [sentences])
  const [narrow, setNarrow] = useState(() => !!window.matchMedia?.('(max-width: 700px)').matches)

  useEffect(() => {
    const q = window.matchMedia?.('(max-width: 700px)')
    if (!q) return
    const on = (e: MediaQueryListEvent) => setNarrow(e.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])

  // the unclear sound: a kolam band whose loops are uneven, like speech that wanders
  const unclear = useMemo(() => {
    const k = kolam(5, 1, 84, 20, 0.22)
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647 - 0.5
    }
    const d = k.d.replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_, x: string, y: string) => {
      const xx = Number(x) + rnd() * 16
      const yy = Number(y) + rnd() * 26
      return `${xx.toFixed(1)} ${yy.toFixed(1)}`
    })
    return { d, dots: k.dots, w: k.width, h: k.height }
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
    <svg ref={wrap} className="ribbon" viewBox={narrow ? '440 26 560 196' : '0 0 1200 240'} aria-hidden focusable="false"
      preserveAspectRatio="xMidYMid meet">
      <g transform={`translate(10 ${120 - unclear.h / 2})`} className="ribbon-unclear">
        {unclear.dots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="5" className="ribbon-dot" />)}
        <path d={unclear.d} fill="none" className="ribbon-wave" />
      </g>
      <path d="M455 128 C 462 128, 466 128, 470 128" className="ribbon-join" fill="none" />
      <path id="ribbon-path" d="M760 128 C 860 40, 960 220, 1060 128 S 1180 50, 1280 110" fill="none" className="ribbon-track" />
      <text className="ribbon-text">
        <textPath ref={textRef} href="#ribbon-path" startOffset="0">{line + line}</textPath>
      </text>
      <g className="ribbon-pill" transform="translate(470 96)">
        <rect width="210" height="64" rx="32" />
        {Array.from({ length: 10 }, (_, i) => {
          const h = [14, 26, 38, 22, 44, 30, 40, 18, 32, 24][i]
          return <rect key={i} className="ribbon-bar" x={60 + i * 12} y={32 - h / 2} width="5" height={h} rx="2.5" style={{ animationDelay: `${(i % 5) * 120}ms` }} />
        })}
        <path className="ribbon-flame" d="M32 14 C40 24 43 31 40 38 C38 44 35 46 32 46 C29 46 26 44 24 38 C21 31 24 24 32 14 Z" />
      </g>
      <g className="ribbon-yes" transform="translate(722 128)">
        <path d="M-42 0 C -30 -2, -20 -38, 0 -38 C 22 -38, 26 -6, 10 4 C -2 12, -16 4, -14 -6 C -10 -22, 20 -14, 38 0" fill="none" />
        <circle cx="0" cy="-16" r="5" />
        <text x="0" y="-52" textAnchor="middle">{yes} ✓</text>
      </g>
    </svg>
  )
}
