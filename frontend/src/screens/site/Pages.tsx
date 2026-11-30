// The website's inner pages. Each opens with its own kolam and tells one part of the story in full.
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { DrawTheLine } from '../../components/DrawTheLine'
import { Icon } from '../../components/Icon'
import { Kolam } from '../../components/Kolam'
import { uiLang, type SiteKey } from '../../i18n'
import { pct } from '../../lib/proof'
import { EndCta } from './Home'
import { CompareArt, DecideArt, FaqList, Feature, GetApp, Languages, LampRow, ListenArt, MadeFor, TeachArt, useCorpus } from './parts'
import { Bar, isEn, More, PageHead, S, Section } from './ui'

function useTitle(k: string) {
  useEffect(() => {
    document.title = `${k} · Pehchaan`
  }, [k])
}

/** One numbered step of a page's story: number, title, text and an optional drawing. */
function Chapter({ n, t, b, art, children }: { n: number; t: SiteKey; b: SiteKey; art?: ReactNode; children?: ReactNode }) {
  return (
    <li className="chapter reveal">
      <span className="chapter-n" aria-hidden>{n}</span>
      <div className="chapter-body">
        <h2><S k={t} /></h2>
        <p><S k={b} /></p>
        {children}
      </div>
      {art && <div className="chapter-art" aria-hidden>{art}</div>}
    </li>
  )
}

export function HowPage() {
  useTitle('How it works')
  return (
    <>
      <PageHead title="howPageTitle" lead="howLead" m={4} n={3} />
      <Section>
        <ol className="chapters">
          <Chapter n={1} t="teachT" b="teachB" art={<TeachArt />} />
          <Chapter n={2} t="listenT" b="listenB" art={<ListenArt />} />
          <Chapter n={3} t="matchT" b="matchB" art={<CompareArt />}>
            <div className="play-wrap inset">
              <h3><S k="playTitle" /></h3>
              <p className="note"><S k="playLead" /></p>
              <DrawTheLine />
              <p className="note play-hint"><S k="playHint" /></p>
            </div>
          </Chapter>
          <Chapter n={4} t="decideT" b="decideB" art={<DecideArt />} />
          <Chapter n={5} t="confirmT" b="confirmB" />
          <Chapter n={6} t="actT" b="actB" />
        </ol>
      </Section>
      <Section title="hoodT" lead="hoodB" tone="raised">
        <div className="features">
          <Feature img="ask" glow="#8fd3ff" t="f1T" b="f1B" />
        </div>
        <More to="/results" k="moreResults" />
      </Section>
      <EndCta />
    </>
  )
}

export function SafetyPage() {
  useTitle('Safety')
  const c = useCorpus()
  const items = ['safe1', 'safe5', 'safe2', 'safe6', 'safe3', 'safe7', 'safe8', 'safe4'] as const
  return (
    <>
      <PageHead title="safePageTitle" lead="safeLead" m={3} n={2} />
      <Section>
        <ul className="rule-grid">
          {items.map((s) => (
            <li key={s} className="reveal">
              <Kolam m={1} n={1} cell={34} stroke={3} dot={3} className="rule-mark" />
              <h2><S k={`${s}T`} /></h2>
              <p><S k={`${s}B`} /></p>
            </li>
          ))}
        </ul>
      </Section>
      {c && (
        <Section tone="ink">
          <div className="big-stats reveal">
            <div><b className="accent">{pct(c.noiseRefused)}</b><span><S k="safeNoise" /></span></div>
            <div><b>{c.falseHaan.haan}</b><span><S k="safeHaan" vars={{ n: c.falseHaan.n }} /></span></div>
            <div><b>{pct(c.wrong)}</b><span><S k="statWrong" /></span></div>
          </div>
        </Section>
      )}
      <Section title="privT" lead="privB">
        <ul className="plain limits">
          <li><S k="lim3" /></li>
          <li><S k="lim4" /></li>
        </ul>
        <More to="/faq" k="moreFaq" />
      </Section>
      <EndCta />
    </>
  )
}

export function ResultsPage() {
  useTitle('Results')
  const c = useCorpus()
  const people = c?.speakers.length ?? 0
  const en = uiLang() === 'en'
  return (
    <>
      <PageHead title="resPageTitle" lead="probLead" m={5} n={3} />
      <Section>
        <div className="big-stats reveal">
          <div><b>{pct(c?.assistant)}</b><span><S k="statAsst" /></span></div>
          <div><b className="accent">{pct(c?.understood)}</b><span><S k="statUs" /></span></div>
          <div><b>{pct(c?.wrong)}</b><span><S k="statWrong" /></span></div>
        </div>
        {c && <p className="note foot-line"><S k="probFoot" vars={{ s: people, n: c.n }} /></p>}
      </Section>
      <Section title="resTitle" lead="resLead" vars={{ s: people }} tone="raised">
        {c && (
          <>
            <div className="result-bars reveal">
              <Bar label={<S k="resAsst" />} value={c.assistant} />
              {c.takes.map((t) => (
                <Bar key={t.takes} us={t.takes === 3} label={<S k="resTakes" vars={{ k: t.takes }} />} value={t.understood} />
              ))}
            </div>
            <h3 className="res-h3"><S k="resPerson" /></h3>
            <div className="table-wrap reveal">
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
      </Section>
      <Section title="resSynT" lead="resSynB">
        <Link className="btn outline more" to="/app/proof"><Icon name="chart" size={22} /> <S k="resMore" /></Link>
      </Section>
      <Section title="limTitle" tone="ink">
        <ul className="plain limits">
          <li><S k="lim1" vars={{ s: people }} /></li>
          <li><S k="lim2" /></li>
          <li><S k="lim3" /></li>
          <li><S k="lim4" /></li>
        </ul>
      </Section>
      <EndCta />
    </>
  )
}

export function FamiliesPage() {
  useTitle('For families')
  return (
    <>
      <PageHead title="famTitle" lead="famLead" m={5} n={2} />
      <Section title="forTitle">
        <MadeFor />
      </Section>
      <Section title="setTitle" tone="raised">
        <ol className="chapters compact">
          {(['set1', 'set2', 'set3', 'set4'] as const).map((k, i) => (
            <li key={k} className="chapter reveal">
              <span className="chapter-n" aria-hidden>{i + 1}</span>
              <div className="chapter-body"><p className="big-p"><S k={k} /></p></div>
            </li>
          ))}
        </ol>
      </Section>
      <Section>
        <div className="features">
          <Feature img="caregiver" glow="#ff6b5e" t="cgTitle" b="cgB" />
          <Feature img="lamps" glow="#ffd27a" t="f4T" b="f4B" flip extra={<LampRow />} />
        </div>
      </Section>
      <Section title="langTitle" lead="langLead">
        <Languages />
      </Section>
      <Section id="get" title="getTitle" lead="getLead" tone="raised">
        <GetApp />
      </Section>
      <EndCta />
    </>
  )
}

export function FaqPage() {
  useTitle('Questions')
  const c = useCorpus()
  const people = c?.speakers.length ?? 0
  return (
    <>
      <PageHead title="faqTitle" m={2} n={1} />
      <Section>
        <FaqList items={[1, 2, 3, 4, 5, 6, 7]} />
      </Section>
      <Section title="limTitle" tone="raised">
        <ul className="plain limits">
          <li><S k="lim1" vars={{ s: people }} /></li>
          <li><S k="lim2" /></li>
          <li><S k="lim3" /></li>
          <li><S k="lim4" /></li>
        </ul>
      </Section>
      <EndCta />
    </>
  )
}

export function NotFoundPage() {
  useTitle('Not found')
  return (
    <section className="not-found">
      <div className="site-wrap">
        <Kolam m={1} n={1} cell={160} stroke={8} dot={10} draw className="nf-kolam" />
        <h1><S k="nfTitle" /></h1>
        <p className="lead"><S k="nfB" /></p>
        <Link className="btn xl primary" to="/"><Icon name="home" size={22} /> <S k="nfHome" /></Link>
        <p className="note">{isEn() ? '' : ''}</p>
      </div>
    </section>
  )
}
