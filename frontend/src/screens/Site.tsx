import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import qrcode from 'qrcode-generator'
import { api } from '../api'
import { Burst } from '../components/Burst'
import { Diya, type Mood } from '../components/Diya'
import { Icon } from '../components/Icon'
import { Lamp } from '../components/Lamp'
import { siteBoth, uiLang, type SiteKey, type Vars } from '../i18n'
import { chooseLang, useLanguages } from '../lib/language'
import { pct, readProof, type CorpusData } from '../lib/proof'

const REPO = 'https://github.com/Prashant-thakur77/pehchaan'

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Website text: the chosen language on top, English quietly below. */
function S({ k, vars }: { k: SiteKey; vars?: Vars }) {
  const t = siteBoth(k, vars)
  const lang = uiLang() === 'en' ? 'en' : 'hi'
  return (
    <span className="bi">
      <span className="bi-hi" lang={lang}>{t.hi}</span>
      {lang !== 'en' && <span className="bi-en" lang="en">{t.en}</span>}
    </span>
  )
}

/** A headline with one highlighted part: "{x}" in the template is replaced by the accent words. */
function Accent({ k, accent }: { k: SiteKey; accent: SiteKey }) {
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
  const en = uiLang() === 'en'
  return (
    <span className="bi">
      <span className="bi-hi" lang={en ? 'en' : 'hi'}>{line(t.hi, a.hi)}</span>
      {!en && <span className="bi-en" lang="en">{line(t.en, a.en)}</span>}
    </span>
  )
}

/** One line of text for attributes (alt, aria-label). */
const plain = (k: SiteKey) => {
  const t = siteBoth(k)
  return uiLang() === 'en' ? t.en : `${t.hi} / ${t.en}`
}

/** The chosen-language text only (inside the decorative phone, which screen readers skip). */
const one = (k: SiteKey) => siteBoth(k)[uiLang() === 'en' ? 'en' : 'hi']

export default function Site() {
  const [c, setC] = useState<CorpusData | null>(null)
  const langs = useLanguages()
  const [sticky, setSticky] = useState(false)
  useEffect(() => {
    document.title = 'Pehchaan'
    api.proof().then((r) => setC(readProof(r)?.corpus ?? null)).catch(() => setC(null))
  }, [])
  useEffect(() => {
    const onScroll = () => setSticky(window.scrollY > 640)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useReveal()
  const people = c?.speakers.length ?? 0
  const en = uiLang() === 'en'
  const appUrl = `${window.location.origin}/app`

  return (
    <div className="site">
      <header className="site-head">
        <div className="site-wrap">
          <Link to="/" className="site-logo">
            <img src="/icon.svg" alt="" width={40} height={40} />
            <span>{en ? 'Pehchaan' : 'पहचान'}</span>
          </Link>
          <nav aria-label="Site">
            <a className="hide-sm" href="#how"><S k="navHow" /></a>
            <a className="hide-sm" href="#results"><S k="navResults" /></a>
            <a className="hide-sm" href="#safety"><S k="navSafety" /></a>
            <a className="hide-sm" href="#faq"><S k="faqTitle" /></a>
            <button className="btn outline lang-toggle" onClick={() => chooseLang(en ? 'hi' : 'en')} lang={en ? 'hi' : 'en'}>
              {en ? 'हिन्दी' : 'English'}
            </button>
            <Link className="btn primary head-cta" to="/app"><S k="ctaOpen" /></Link>
          </nav>
        </div>
      </header>

      <main>
        <div className="site-wrap">
          <section className="site-hero">
            <div>
              <h1><Accent k="heroTitle" accent="heroAccent" /></h1>
              <p className="lead"><S k="heroLead" /></p>
              <div className="site-cta">
                <Link className="btn xl primary" to="/app"><Icon name="play" size={24} /> <S k="ctaOpen" /></Link>
                <a className="btn xl outline" href="#get"><Icon name="download" size={24} /> <S k="ctaRun" /></a>
              </div>
              <p className="platforms"><S k="platforms" /></p>
              <div className="hero-foot">
                <Qr text={appUrl} label={plain('qrT')} />
                <p className="note hero-note"><Icon name="shield" size={18} /> <S k="heroNote" /></p>
              </div>
            </div>
            <LivePhone />
          </section>
        </div>

        <SoundToSentence />

        <Section id="problem" title="probTitle" lead="probLead">
          <div className="big-stats reveal">
            <div><b>{pct(c?.assistant)}</b><span><S k="statAsst" /></span></div>
            <div><b className="accent">{pct(c?.understood)}</b><span><S k="statUs" /></span></div>
            <div><b>{pct(c?.wrong)}</b><span><S k="statWrong" /></span></div>
          </div>
          {c && <p className="note foot-line"><S k="probFoot" vars={{ s: people, n: c.n }} /></p>}
        </Section>

        <Section id="how" title="howTitle" lead="howLead">
          <ol className="steps">
            <Step n={1} t="step1T" b="step1B" art={<TeachArt />} />
            <Step n={2} t="step2T" b="step2B" art={<ListenArt />} />
            <Step n={3} t="step3T" b="step3B" art={<CompareArt />} />
            <Step n={4} t="step4T" b="step4B" art={<DecideArt />} />
          </ol>
        </Section>

        <Section id="app" title="featTitle">
          <div className="features">
            <Feature img="ask" glow="#8fd3ff" t="f1T" b="f1B" />
            <Feature img="speak" glow="#ffb627" t="f2T" b="f2B" flip />
            <Feature img="caregiver" glow="#ff6b5e" t="f3T" b="f3B" />
            <Feature img="lamps" glow="#ffd27a" t="f4T" b="f4B" flip extra={<LampRow />} />
            <Feature img="welcome" glow="#f8a4d2" t="f5T" b="f5B" extra={<MoodRow />} />
          </div>
        </Section>

        <Section id="for" title="forTitle">
          <MadeFor />
        </Section>

        <Section id="safety" title="safeTitle" lead="safeLead">
          <div className="two-col">
            <ul className="plain">
              {(['safe1', 'safe2', 'safe3', 'safe4'] as const).map((s) => (
                <li key={s} className="reveal"><b><S k={`${s}T`} /></b><S k={`${s}B`} /></li>
              ))}
            </ul>
            {c && (
              <div className="big-stats one reveal">
                <div><b className="accent">{pct(c.noiseRefused)}</b><span><S k="safeNoise" /></span></div>
                <div><b>{c.falseHaan.haan}</b><span><S k="safeHaan" vars={{ n: c.falseHaan.n }} /></span></div>
              </div>
            )}
          </div>
        </Section>

        <Section id="results" title="resTitle" lead="resLead" vars={{ s: people }}>
          {c && (
            <>
              <div className="result-bars reveal">
                <Bar label={<S k="resAsst" />} value={c.assistant} />
                {c.takes.map((t) => (
                  <Bar key={t.takes} us={t.takes === 3} label={<S k="resTakes" vars={{ k: t.takes }} />} value={t.understood} />
                ))}
              </div>
              <h3 className="res-h3"><S k="resPerson" /></h3>
              <div className="table-wrap">
                <table className="lab-table">
                  <thead>
                    <tr><th><S k="resWho" /></th><th><S k="resN" /></th><th>Whisper</th><th>{en ? 'Pehchaan' : 'पहचान'}</th></tr>
                  </thead>
                  <tbody>
                    {c.speakers.map((s) => (
                      <tr key={s.speaker}>
                        <td>{s.speaker}</td>
                        <td>{s.n}</td>
                        <td>{pct(s.assistant)}</td>
                        <td><b>{pct(s.pehchaan)}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <Link className="btn outline more" to="/app/proof"><Icon name="chart" size={22} /> <S k="resMore" /></Link>
        </Section>

        <Section id="languages" title="langTitle" lead="langLead">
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
        </Section>

        <Section id="get" title="getTitle" lead="getLead">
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
              <Qr text={appUrl} label={plain('qrT')} big />
            </div>
          </div>
        </Section>

        <Section id="faq" title="faqTitle">
          <div className="faq">
            {([1, 2, 3, 4, 5, 6, 7] as const).map((i) => (
              <details key={i} className="reveal">
                <summary><S k={`q${i}`} /><span className="plus" aria-hidden>+</span></summary>
                <p><S k={`a${i}`} /></p>
              </details>
            ))}
          </div>
        </Section>

        <Section id="limits" title="limTitle">
          <ul className="plain limits">
            <li><S k="lim1" vars={{ s: people }} /></li>
            <li><S k="lim2" /></li>
            <li><S k="lim3" /></li>
            <li><S k="lim4" /></li>
          </ul>
        </Section>

        <section className="end-cta">
          <div className="site-wrap end-grid">
            <div>
              <h2><Accent k="endTitle" accent="endAccent" /></h2>
              <p className="lead"><S k="endLead" /></p>
              <Link className="btn xl black" to="/app"><Icon name="play" size={24} /> <S k="ctaOpen" /></Link>
            </div>
            <div className="end-diya" aria-hidden>
              <Diya mood="happy" color="#fff1c9" />
            </div>
          </div>
        </section>
      </main>

      <footer className="site-foot">
        <div className="site-wrap">
          <p className="big" aria-hidden>{en ? 'Pehchaan' : 'पहचान'}</p>
          <nav className="row foot-links" aria-label="Footer">
            <Link to="/app"><S k="footApp" /></Link>
            <Link to="/app/proof"><S k="footProof" /></Link>
            <a href={REPO}>GitHub</a>
          </nav>
          <p className="note"><S k="footNote" /></p>
        </div>
      </footer>

      {sticky && (
        <div className="sticky-cta">
          <Link className="btn primary" to="/app"><Icon name="play" size={22} /> <S k="ctaOpen" /></Link>
        </div>
      )}
    </div>
  )
}

/** Adds .in to every .reveal element as it scrolls into view (all shown at once under reduced motion). */
function useReveal() {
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
      { rootMargin: '0px 0px -8% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  })
}

function Section({ id, title, lead, vars, children }: { id: string; title: SiteKey; lead?: SiteKey; vars?: Vars; children: ReactNode }) {
  return (
    <section id={id} className="site-section">
      <div className="site-wrap">
        <h2 className="reveal"><S k={title} /></h2>
        {lead && <p className="sub reveal"><S k={lead} vars={vars} /></p>}
        {children}
      </div>
    </section>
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

function LivePhone() {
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

/** Waveform bars; irregular on purpose (unclear speech), animated when live. */
function Wave({ n, live, seed = 1 }: { n: number; live?: boolean; seed?: number }) {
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

/* ---------------- the signature strip: unclear sound -> own recordings -> clear sentence ---------------- */

function SoundToSentence() {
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

function Feature({ img, glow, t, b, flip, extra }: { img: string; glow: string; t: SiteKey; b: SiteKey; flip?: boolean; extra?: ReactNode }) {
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

function LampRow() {
  return (
    <div className="lamp-row" aria-hidden>
      {[true, true, true, false, false].map((lit, i) => <Lamp key={i} lit={lit} size={52} />)}
    </div>
  )
}

function MoodRow() {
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

function MadeFor() {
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

/* ---------------- QR code to open the app on a phone ---------------- */

function Qr({ text, label, big }: { text: string; label: string; big?: boolean }) {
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
      <svg viewBox={`-2 -2 ${code.n + 4} ${code.n + 4}`} role="img" aria-label={`${label}: ${text}`} shapeRendering="crispEdges">
        <rect x={-2} y={-2} width={code.n + 4} height={code.n + 4} fill="#f3ebdd" />
        <path d={code.d} fill="#141414" />
      </svg>
      <figcaption><S k="qrT" /></figcaption>
    </figure>
  )
}

function Step({ n, t, b, art }: { n: number; t: SiteKey; b: SiteKey; art: ReactNode }) {
  return (
    <li className="step reveal">
      <h3><span className="num">{n}</span> <S k={t} /></h3>
      <div className="art" aria-hidden>{art}</div>
      <p><S k={b} /></p>
    </li>
  )
}

function Bar({ label, value, us }: { label: ReactNode; value: number | null; us?: boolean }) {
  return (
    <div className={`rb ${us ? 'us' : ''}`}>
      <span className="rb-label">{label}</span>
      <span className="rb-track"><span style={{ width: `${(value ?? 0) * 100}%` }} /></span>
      <span className="rb-val">{pct(value)}</span>
    </div>
  )
}

/* Small drawings for the four steps (decoration only). */
const WAVE = [3, 6, 10, 7, 12, 16, 11, 8, 14, 9, 5, 10, 13, 7, 4, 8, 11, 6, 3, 5]

function TeachArt() {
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

function ListenArt() {
  const cells = []
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 16; x++) {
      const v = (Math.sin(x * 1.3 + y * 2.1) + Math.cos(x * 0.7 - y)) / 4 + 0.5
      cells.push(<rect key={`${x}-${y}`} x={14 + x * 12} y={16 + y * 16} width={10} height={14} rx={2} fill="currentColor" opacity={0.15 + v * 0.8} />)
    }
  return <svg viewBox="0 0 220 110" width="100%" height="100%">{cells}</svg>
}

function CompareArt() {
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

function DecideArt() {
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
