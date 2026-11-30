// Small building blocks shared by every website page.
import { useEffect, useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import qrcode from 'qrcode-generator'
import { Icon } from '../../components/Icon'
import { Kolam } from '../../components/Kolam'
import { siteBoth, uiLang, type SiteKey, type Vars } from '../../i18n'
import { pct } from '../../lib/proof'

export const REPO = 'https://github.com/Prashant-thakur77/pehchaan'

export const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const isEn = () => uiLang() === 'en'

/** Website text in the chosen language only: Hindi when Hindi is chosen, English when English is. */
export function S({ k, vars }: { k: SiteKey; vars?: Vars }) {
  const t = siteBoth(k, vars)
  const en = isEn()
  return (
    <span className="bi">
      <span className="bi-hi" lang={en ? 'en' : 'hi'}>{en ? t.en : t.hi}</span>
    </span>
  )
}

/** A headline with one highlighted part: "{x}" in the template is replaced by the accent words. */
export function Accent({ k, accent }: { k: SiteKey; accent: SiteKey }) {
  const t = siteBoth(k)
  const a = siteBoth(accent)
  const line = (s: string, x: string) => {
    const [before, after] = s.split('{x}')
    return (
      <>
        {before}
        <em>{x}</em>
        {after}
      </>
    )
  }
  const en = isEn()
  return (
    <span className="bi">
      <span className="bi-hi" lang={en ? 'en' : 'hi'}>{en ? line(t.en, a.en) : line(t.hi, a.hi)}</span>
    </span>
  )
}

/** One line of text for attributes (alt, aria-label), in the chosen language. */
export const plain = (k: SiteKey, vars?: Vars) => {
  const t = siteBoth(k, vars)
  return isEn() ? t.en : t.hi
}

/** The chosen-language text only (inside decorative art that screen readers skip). */
export const one = (k: SiteKey) => siteBoth(k)[isEn() ? 'en' : 'hi']

/** Adds .in to every .reveal element as it scrolls into view (all at once under reduced motion). */
export function useReveal(dep: unknown) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.site .reveal:not(.in)'))
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'))
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    )
    els.forEach((e) => io.observe(e))
    // parts that arrive later (numbers loaded from the server) reveal too
    const root = document.querySelector('.site')
    const mo = new MutationObserver(() => {
      document.querySelectorAll('.site .reveal:not(.in)').forEach((e) => io.observe(e))
    })
    if (root) mo.observe(root, { childList: true, subtree: true })
    return () => {
      io.disconnect()
      mo.disconnect()
    }
  }, [dep])
}

export function Section({ id, title, lead, vars, tone, children }: {
  id?: string
  title?: SiteKey
  lead?: SiteKey
  vars?: Vars
  tone?: 'raised' | 'ink'
  children: ReactNode
}) {
  return (
    <section id={id} className={`site-section ${tone ? `tone-${tone}` : ''}`}>
      <div className="site-wrap">
        {title && (
          <div className="section-head">
            <div>
              <h2 className="reveal"><S k={title} /></h2>
              {lead && <p className="sub reveal"><S k={lead} vars={vars} /></p>}
            </div>
            <SectionKolam seed={title} />
          </div>
        )}
        {!title && lead && <p className="sub reveal"><S k={lead} vars={vars} /></p>}
        {children}
      </div>
    </section>
  )
}

// grids whose sides share no factor, so each draws as one continuous line
const GRIDS: [number, number][] = [[3, 2], [4, 3], [5, 2], [5, 3], [3, 1], [4, 1], [5, 4], [2, 1], [7, 2], [5, 1]]

/** Every section heading gets its own small kolam, drawn as it scrolls into view. */
function SectionKolam({ seed }: { seed: string }) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const [m, n] = GRIDS[h % GRIDS.length]
  return <Kolam m={m} n={n} cell={46} stroke={3.5} dot={4} className={`section-kolam reveal k${m}x${n}`} />
}

/** A "read more" link to an inner page. */
export function More({ to, k }: { to: string; k: SiteKey }) {
  return (
    <Link className="more-link reveal" to={to}>
      <S k={k} /> <Icon name="arrow" size={22} />
    </Link>
  )
}

/** The opening of an inner page: title, lead and the page's own kolam. */
export function PageHead({ title, lead, m, n, vars }: { title: SiteKey; lead?: SiteKey; m: number; n: number; vars?: Vars }) {
  return (
    <header className="page-head">
      <div className="site-wrap page-head-grid">
        <div>
          <h1><S k={title} /></h1>
          {lead && <p className="lead"><S k={lead} vars={vars} /></p>}
        </div>
        <Kolam m={m} n={n} cell={70} stroke={5} dot={5} draw className="page-kolam" />
      </div>
    </header>
  )
}

/** QR code that opens the app on a phone. */
export function Qr({ text, big }: { text: string; big?: boolean }) {
  const code = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(text)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { d, n }
  }, [text])
  return (
    <figure className={`qr ${big ? 'big' : ''}`}>
      <svg viewBox={`-2 -2 ${code.n + 4} ${code.n + 4}`} role="img" aria-label={`${plain('qrT')}: ${text}`} shapeRendering="crispEdges">
        <rect x={-2} y={-2} width={code.n + 4} height={code.n + 4} fill="#fbf8f1" />
        <path d={code.d} fill="#1f2233" />
      </svg>
      <figcaption><S k="qrT" /></figcaption>
    </figure>
  )
}

/** Waveform bars; irregular on purpose (unclear speech), animated when live. */
export function Wave({ n, live, seed = 1 }: { n: number; live?: boolean; seed?: number }) {
  const bars = useMemo(
    () => Array.from({ length: n }, (_, k) => 0.2 + Math.abs(Math.sin(k * 1.7 * seed) * Math.cos(k * 0.6 + seed)) * 0.8),
    [n, seed],
  )
  return (
    <span className={`wave ${live ? 'live' : ''}`} aria-hidden>
      {bars.map((h, k) => (
        <i key={k} style={{ height: `${Math.round(h * 100)}%`, animationDelay: `${(k % 7) * 90}ms` }} />
      ))}
    </span>
  )
}

export function Bar({ label, value, us }: { label: ReactNode; value: number | null; us?: boolean }) {
  return (
    <div className={`rb ${us ? 'us' : ''}`}>
      <span className="rb-label">{label}</span>
      <span className="rb-track"><span style={{ width: `${(value ?? 0) * 100}%` }} /></span>
      <span className="rb-val">{pct(value)}</span>
    </div>
  )
}
