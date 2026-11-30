// Pieces of the website used on more than one page.
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { Burst } from '../../components/Burst'
import { Diya, type Mood } from '../../components/Diya'
import { Icon } from '../../components/Icon'
import { Lamp } from '../../components/Lamp'
import { uiLang, type SiteKey } from '../../i18n'
import { chooseLang, useLanguages } from '../../lib/language'
import { readProof, type CorpusData } from '../../lib/proof'
import { one, plain, Qr, reducedMotion, REPO, S, Wave } from './ui'

/** The TORGO results from eval/results.json (null while loading or if the server has none). */
export function useCorpus(): CorpusData | null {
  const [c, setC] = useState<CorpusData | null>(null)
  useEffect(() => {
    api.proof().then((r) => setC(readProof(r)?.corpus ?? null)).catch(() => setC(null))
  }, [])
  return c
}

export function Languages() {
  const langs = useLanguages()
  return (
    <ul className="lang-cloud">
      {langs.map((l) => (
        <li key={l.code}>
          <button className="lang-chip" onClick={() => chooseLang(l.code)} lang={l.code}>
            {l.name}
            {l.name !== l.name_en && <small lang="en">{l.name_en}</small>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function GetApp() {
  const appUrl = `${window.location.origin}/app`
  return (
    <div className="get-grid">
      <ol className="get-steps">
        <li>
          <span className="num">1</span>
          <div>
            <b><S k="get1T" /></b>
            <p><S k="get1B" /></p>
            <Link className="link-big" to="/app">{`${window.location.host}/app`}</Link>
          </div>
        </li>
        <li>
          <span className="num">2</span>
          <div><b><S k="get2T" /></b><p><S k="get2B" /></p></div>
        </li>
        <li>
          <span className="num">3</span>
          <div>
            <b><S k="get3T" /></b>
            <p><S k="get3B" /></p>
            <code className="code">docker compose up --build</code>
            <a className="btn outline gh" href={REPO}><Icon name="download" size={20} /> GitHub</a>
          </div>
        </li>
      </ol>
      <div className="get-qr reveal">
        <Qr text={appUrl} big />
      </div>
    </div>
  )
}

export function FaqList({ items }: { items: readonly (1 | 2 | 3 | 4 | 5 | 6 | 7)[] }) {
  return (
    <div className="faq">
      {items.map((i) => (
        <details key={i} className="reveal">
          <summary><S k={`q${i}`} /><span className="plus" aria-hidden>+</span></summary>
          <p><S k={`a${i}`} /></p>
        </details>
      ))}
    </div>
  )
}

/* ---------------- hero: the real flow, playing on a loop ---------------- */

type Beat = 'listen' | 'think' | 'ask' | 'yes' | 'say'
const BEATS: { beat: Beat; ms: number; mood: Mood; color: string; step: number }[] = [
  { beat: 'listen', ms: 2600, mood: 'listening', color: '#7ee2a8', step: 0 },
  { beat: 'think', ms: 1300, mood: 'thinking', color: '#ffd27a', step: 1 },
  { beat: 'ask', ms: 2600, mood: 'asking', color: '#8fd3ff', step: 2 },
  { beat: 'yes', ms: 1500, mood: 'asking', color: '#8fd3ff', step: 2 },
  { beat: 'say', ms: 3400, mood: 'happy', color: '#ffb627', step: 3 },
]
const STEP_KEYS = ['step2T', 'step3T', 'step4T', 'demoSay'] as const

export function LivePhone() {
  const [i, setI] = useState(() => (reducedMotion() ? 2 : 0))
  useEffect(() => {
    if (reducedMotion()) return
    const t = window.setTimeout(() => setI((x) => (x + 1) % BEATS.length), BEATS[i].ms)
    return () => window.clearTimeout(t)
  }, [i])
  const b = BEATS[i]
  return (
    <div className="mini-phone" aria-hidden>
      <div className="mini-screen">
        <div className={`hero mood-${b.mood}`} style={{ ['--main' as string]: b.color }}>
          <div className="hero-bar">
            <span className="hero-wm">{uiLang() === 'en' ? 'Pehchaan' : 'पहचान'}</span>
            <span className="tag phase-tag">{one(STEP_KEYS[b.step])}</span>
          </div>
          <Diya mood={b.mood} color={b.color} level={b.beat === 'listen' ? 0.6 : 0} />
          {b.step >= 2 && <span className="hero-badge"><Icon name="water" size={26} /></span>}
        </div>
        <div className="mini-body" key={b.beat}>
          {b.beat === 'listen' && (
            <>
              <p className="q">{one('demoListen')}</p>
              <Wave n={22} live />
            </>
          )}
          {b.beat === 'think' && (
            <>
              <p className="q">{one('demoThink')}</p>
              <span className="dots3"><i /><i /><i /></span>
            </>
          )}
          {(b.beat === 'ask' || b.beat === 'yes') && (
            <>
              <p className="a">{one('demoAsk')}</p>
              <span className="mini-ans"><span className="ans yes">✓</span><span className="ans no">✕</span></span>
              {b.beat === 'yes' && <span className="bubble">{one('demoYes')}</span>}
            </>
          )}
          {b.beat === 'say' && (
            <>
              <Burst count={16} />
              <p className="a big">{one('demoSay')}</p>
              <span className="speaker"><Icon name="speak" size={22} /></span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------------- the signature strip: unclear sound -> own recordings -> clear sentence ---------------- */

export function SoundToSentence() {
  return (
    <section className="sig" aria-labelledby="sig-title">
      <div className="site-wrap">
        <h2 id="sig-title" className="reveal"><S k="sigTitle" /></h2>
        <div className="sig-row reveal">
          <div className="sig-cell">
            <div className="sig-art"><Wave n={28} live seed={2.3} /></div>
            <p><S k="sigSound" /></p>
          </div>
          <span className="sig-arrow" aria-hidden>→</span>
          <div className="sig-cell">
            <div className="sig-art match">
              <span className="sig-diya"><Diya mood="thinking" color="#ffd27a" /></span>
              <span className="takes3">
                <Wave n={12} seed={1.1} />
                <Wave n={12} seed={1.4} />
                <Wave n={12} seed={1.2} />
              </span>
            </div>
            <p><S k="sigMatch" /></p>
          </div>
          <span className="sig-arrow" aria-hidden>→</span>
          <div className="sig-cell">
            <div className="sig-art out">
              <span className="sig-sentence" lang={uiLang() === 'en' ? 'en' : 'hi'}>{one('demoSay')}</span>
            </div>
            <p><S k="sigOut" /></p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------- feature rows with real app screens ---------------- */

export function Feature({ img, glow, t, b, flip, extra }: { img: string; glow: string; t: SiteKey; b: SiteKey; flip?: boolean; extra?: ReactNode }) {
  return (
    <article className={`feature reveal ${flip ? 'flip' : ''}`}>
      <div className="feature-text">
        <h3><S k={t} /></h3>
        <p><S k={b} /></p>
        {extra}
      </div>
      <figure className="shot" style={{ ['--glow' as string]: glow }}>
        <img src={`/site/${img}.webp`} alt={plain(t)} width={390} height={844} loading="lazy" decoding="async" />
      </figure>
    </article>
  )
}

export function LampRow() {
  return (
    <div className="lamp-row" aria-hidden>
      {[true, true, true, false, false].map((lit, i) => <Lamp key={i} lit={lit} size={52} />)}
    </div>
  )
}

export function MoodRow() {
  const moods: [Mood, string][] = [['listening', '#7ee2a8'], ['thinking', '#ffd27a'], ['asking', '#8fd3ff'], ['happy', '#ffb627'], ['sleep', '#f8a4d2']]
  return (
    <div className="mood-row" aria-hidden>
      {moods.map(([m, col]) => (
        <span key={m} className={`mood-tile hero mood-${m}`} style={{ ['--main' as string]: col }}>
          <Diya mood={m} color={col} />
        </span>
      ))}
    </div>
  )
}

/* ---------------- who it is for: tabs ---------------- */

const FOR: { id: string; tab: SiteKey; body: SiteKey; mood: Mood; color: string }[] = [
  { id: 'person', tab: 'for1Tab', body: 'for1B', mood: 'happy', color: '#ffb627' },
  { id: 'carer', tab: 'for2Tab', body: 'for2B', mood: 'listening', color: '#f8a4d2' },
  { id: 'therapist', tab: 'for3Tab', body: 'for3B', mood: 'thinking', color: '#8fd3ff' },
]

export function MadeFor() {
  const [on, setOn] = useState(0)
  const t = FOR[on]
  const move = (to: number) => {
    setOn(to)
    window.setTimeout(() => document.getElementById(`tab-${FOR[to].id}`)?.focus(), 0)
  }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') move((on + 1) % FOR.length)
    if (e.key === 'ArrowLeft') move((on + FOR.length - 1) % FOR.length)
  }
  return (
    <div className="made-for reveal">
      <div className="tabs-row" role="tablist" aria-label={plain('forTitle')} onKeyDown={key}>
        {FOR.map((x, i) => (
          <button key={x.id} id={`tab-${x.id}`} role="tab" aria-selected={i === on} aria-controls={`panel-${x.id}`}
            tabIndex={i === on ? 0 : -1} className={`tab ${i === on ? 'on' : ''}`} onClick={() => setOn(i)}>
            <S k={x.tab} />
          </button>
        ))}
      </div>
      <div className="for-panel" role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} key={t.id}>
        <p className="for-text"><S k={t.body} /></p>
        <span className={`for-art hero mood-${t.mood}`} style={{ ['--main' as string]: t.color }} aria-hidden>
          <Diya mood={t.mood} color={t.color} />
        </span>
      </div>
    </div>
  )
}

export function Step({ n, t, b, art }: { n: number; t: SiteKey; b: SiteKey; art: ReactNode }) {
  return (
    <li className="step reveal">
      <h3><span className="num">{n}</span> <S k={t} /></h3>
      <div className="art" aria-hidden>{art}</div>
      <p><S k={b} /></p>
    </li>
  )
}

/* Small drawings for the four steps (decoration only). */
const WAVE = [3, 6, 10, 7, 12, 16, 11, 8, 14, 9, 5, 10, 13, 7, 4, 8, 11, 6, 3, 5]

export function TeachArt() {
  return (
    <svg viewBox="0 0 220 110" width="100%" height="100%">
      {[0, 1, 2].map((r) => (
        <g key={r} transform={`translate(14 ${22 + r * 32})`}>
          {WAVE.map((h, i) => {
            const hh = h * (0.7 + 0.15 * ((i + r) % 3))
            return <rect key={i} x={i * 9} y={-hh / 2} width={5} height={hh} rx={2.5} fill="currentColor" opacity={0.55 + r * 0.2} />
          })}
          <text x={190} y={5} fontSize={13} fill="#b5ac9e">{r + 1}</text>
        </g>
      ))}
    </svg>
  )
}

export function ListenArt() {
  const cells = []
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 16; x++) {
      const v = (Math.sin(x * 1.3 + y * 2.1) + Math.cos(x * 0.7 - y)) / 4 + 0.5
      cells.push(<rect key={`${x}-${y}`} x={14 + x * 12} y={16 + y * 16} width={10} height={14} rx={2} fill="currentColor" opacity={0.15 + v * 0.8} />)
    }
  return <svg viewBox="0 0 220 110" width="100%" height="100%">{cells}</svg>
}

export function CompareArt() {
  return (
    <svg viewBox="0 0 220 110" width="100%" height="100%">
      {Array.from({ length: 8 }, (_, i) => (
        <line key={`h${i}`} x1={60} x2={160} y1={8 + i * 13} y2={8 + i * 13} stroke="#b5ac9e" opacity={0.2} />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <line key={`v${i}`} y1={8} y2={99} x1={60 + i * 14.3} x2={60 + i * 14.3} stroke="#b5ac9e" opacity={0.2} />
      ))}
      <path className="draw" d="M60 99 C 80 96, 88 70, 100 62 S 130 40, 140 26 S 155 10, 160 8" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" pathLength={1} />
    </svg>
  )
}

export function DecideArt() {
  const rows = [0.92, 0.5, 0.3]
  return (
    <svg viewBox="0 0 220 110" width="100%" height="100%">
      {rows.map((w, i) => (
        <g key={i} transform={`translate(20 ${20 + i * 26})`}>
          <rect width={180} height={10} rx={5} fill="#2b2a27" />
          <rect width={180 * w} height={10} rx={5} fill={i === 0 ? 'currentColor' : '#b5ac9e'} />
        </g>
      ))}
      <line x1={155} x2={155} y1={12} y2={84} stroke="#f4583e" strokeWidth={2} />
    </svg>
  )
}
