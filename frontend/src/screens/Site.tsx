import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Bi } from '../components/Bi'
import { Diya } from '../components/Diya'
import { Icon } from '../components/Icon'
import { siteBoth, uiLang, type SiteKey, type Vars } from '../i18n'
import { chooseLang, useLanguages } from '../lib/language'
import { pct, readProof, type CorpusData } from '../lib/proof'

const REPO = 'https://github.com/Prashant-thakur77/pehchaan'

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

export default function Site() {
  const [c, setC] = useState<CorpusData | null>(null)
  const langs = useLanguages()
  useEffect(() => {
    document.title = 'Pehchaan'
    api.proof().then((r) => setC(readProof(r)?.corpus ?? null)).catch(() => setC(null))
  }, [])
  const people = c?.speakers.length ?? 0
  const en = uiLang() === 'en'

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
            <a className="hide-sm" href="#get"><S k="navGet" /></a>
            <button className="btn outline lang-toggle" onClick={() => chooseLang(en ? 'hi' : 'en')} lang={en ? 'hi' : 'en'}>
              {en ? 'हिन्दी' : 'English'}
            </button>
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
              <p className="note hero-note"><Icon name="shield" size={18} /> <S k="heroNote" /></p>
            </div>
            <div className="mini-phone" aria-hidden>
              <div className="mini-screen">
                <div className="hero mood-idle">
                  <div className="hero-bar"><span className="hero-wm">{en ? 'Pehchaan' : 'पहचान'}</span></div>
                  <Diya mood="idle" color="#ffb627" />
                </div>
                <div className="mini-body">
                  <p className="a"><Bi k="talkHello" /></p>
                  <span className="btn primary"><Icon name="mic" size={22} /> <Bi k="talkStart" /></span>
                </div>
              </div>
            </div>
          </section>
        </div>

        <Section id="problem" title="probTitle" lead="probLead">
          <div className="big-stats">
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

        <Section id="safety" title="safeTitle" lead="safeLead">
          <div className="two-col">
            <ul className="plain">
              {(['safe1', 'safe2', 'safe3', 'safe4'] as const).map((s) => (
                <li key={s}><b><S k={`${s}T`} /></b><S k={`${s}B`} /></li>
              ))}
            </ul>
            {c && (
              <div className="big-stats one">
                <div><b className="accent">{pct(c.noiseRefused)}</b><span><S k="safeNoise" /></span></div>
                <div><b>{c.falseHaan.haan}</b><span><S k="safeHaan" vars={{ n: c.falseHaan.n }} /></span></div>
              </div>
            )}
          </div>
        </Section>

        <Section id="results" title="resTitle" lead="resLead" vars={{ s: people }}>
          {c && (
            <>
              <div className="result-bars">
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
        </Section>

        <Section id="limits" title="limTitle">
          <ul className="plain limits">
            <li><S k="lim1" vars={{ s: people }} /></li>
            <li><S k="lim2" /></li>
            <li><S k="lim3" /></li>
            <li><S k="lim4" /></li>
          </ul>
        </Section>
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
    </div>
  )
}

function Section({ id, title, lead, vars, children }: { id: string; title: SiteKey; lead?: SiteKey; vars?: Vars; children: ReactNode }) {
  return (
    <section id={id} className="site-section">
      <div className="site-wrap">
        <h2><S k={title} /></h2>
        {lead && <p className="sub"><S k={lead} vars={vars} /></p>}
        {children}
      </div>
    </section>
  )
}

function Step({ n, t, b, art }: { n: number; t: SiteKey; b: SiteKey; art: ReactNode }) {
  return (
    <li className="step">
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
      <path d="M60 99 C 80 96, 88 70, 100 62 S 130 40, 140 26 S 155 10, 160 8" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" />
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
