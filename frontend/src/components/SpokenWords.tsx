import { useEffect, useRef } from 'react'

/**
 * A statement whose words light up one by one as it scrolls into view, like speech arriving.
 * Every word stays readable before it lights (muted colour, not hidden); under reduced motion all
 * words are lit at once.
 */
export function SpokenWords({ text, lang }: { text: string; lang: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const words = text.split(' ')
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const spans = Array.from(el.querySelectorAll<HTMLSpanElement>('span'))
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      spans.forEach((s) => s.classList.add('lit'))
      return
    }
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      const p = Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height + vh * 0.3)))
      const n = Math.round(p * spans.length)
      spans.forEach((s, i) => s.classList.toggle('lit', i < n))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [text])
  return (
    <p className="spoken" ref={ref} lang={lang}>
      {words.map((w, i) => (
        <span key={i}>{w}{i < words.length - 1 ? ' ' : ''}</span>
      ))}
    </p>
  )
}
