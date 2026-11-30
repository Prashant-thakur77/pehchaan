import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Diya } from '../../components/Diya'
import { DrawTheLine } from '../../components/DrawTheLine'
import { Icon } from '../../components/Icon'
import { Kolam } from '../../components/Kolam'
import { SoundRibbon } from '../../components/SoundRibbon'
import { SpokenWords } from '../../components/SpokenWords'
import { siteBoth } from '../../i18n'
import { pct } from '../../lib/proof'
import {
  CompareArt, DecideArt, FaqList, Feature, GetApp, Languages, LampRow, ListenArt, LivePhone, MadeFor, MoodRow,
  SoundToSentence, Step, TeachArt, useCorpus,
} from './parts'
import { Accent, Bar, isEn, More, one, plain, Qr, S, Section } from './ui'

/** The home page tells the whole story on its own; each part links to its own page. */
export default function Home() {
  const c = useCorpus()
  const people = c?.speakers.length ?? 0
  useEffect(() => {
    document.title = 'Pehchaan · पहचान'
  }, [])
  const appUrl = `${window.location.origin}/app`
  const r = siteBoth('ribbon')
  const ribbon = isEn() ? r.en.split('|') : r.hi.split('|').flatMap((h, i) => [h, r.en.split('|')[i]])

  return (
    <>
      <section className="home-hero">
        <div className="site-wrap hero-grid">
          <div className="hero-copy">
            <h1><Accent k="heroTitle" accent="heroAccent" /></h1>
            <p className="lead"><S k="heroLead" /></p>
            <div className="site-cta">
              <Link className="btn xl primary" to="/app"><Icon name="play" size={24} /> <S k="ctaOpen" /></Link>
              <Link className="btn xl outline" to="/how"><S k="navHow" /> <Icon name="arrow" size={22} /></Link>
            </div>
            <p className="platforms"><S k="platforms" /></p>
            <div className="hero-foot">
              <Qr text={appUrl} />
              <p className="note hero-note"><Icon name="shield" size={18} /> <S k="heroNote" /></p>
            </div>
          </div>
          <div className="hero-stage-art">
            <Kolam m={7} n={5} cell={100} stroke={6} dot={6} draw className="hero-kolam" />
            <LivePhone />
          </div>
        </div>
      </section>

      <div className="ribbon-band">
        <SoundRibbon sentences={ribbon} yes={one('demoYes')} />
      </div>

      <section className="statement" aria-label={plain('statement')}>
        <div className="site-wrap">
          <Kolam m={2} n={1} cell={40} stroke={3} dot={3} className="statement-mark" />
          <SpokenWords text={one('statement')} lang={isEn() ? 'en' : 'hi'} />
          {!isEn() && <p className="statement-en" lang="en">{siteBoth('statement').en}</p>}
        </div>
      </section>

      <SoundToSentence />

      <Section id="play" title="playTitle" lead="playLead" tone="raised">
        <div className="play-wrap reveal">
          <DrawTheLine />
          <p className="note play-hint"><S k="playHint" /></p>
        </div>
        <More to="/how" k="moreHow" />
      </Section>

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
        <More to="/how" k="moreHow" />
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

      <Section id="safety" title="safeTitle" lead="safeLead" tone="ink">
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
        <More to="/safety" k="moreSafety" />
      </Section>

      <Section id="for" title="forTitle">
        <MadeFor />
        <More to="/families" k="moreFamilies" />
      </Section>

      <Section id="results" title="resTitle" lead="resLead" vars={{ s: people }} tone="raised">
        {c && (
          <div className="result-bars reveal">
            <Bar label={<S k="resAsst" />} value={c.assistant} />
            {c.takes.map((t) => (
              <Bar key={t.takes} us={t.takes === 3} label={<S k="resTakes" vars={{ k: t.takes }} />} value={t.understood} />
            ))}
          </div>
        )}
        <More to="/results" k="moreResults" />
      </Section>

      <Section id="languages" title="langTitle" lead="langLead">
        <Languages />
      </Section>

      <Section id="get" title="getTitle" lead="getLead">
        <GetApp />
      </Section>

      <Section id="faq" title="faqTitle">
        <FaqList items={[1, 2, 3, 4]} />
        <More to="/faq" k="moreFaq" />
      </Section>

      <EndCta />
    </>
  )
}

export function EndCta() {
  return (
    <section className="end-cta">
      <div className="site-wrap end-grid">
        <div>
          <h2><Accent k="endTitle" accent="endAccent" /></h2>
          <p className="lead"><S k="endLead" /></p>
          <Link className="btn xl black" to="/app"><Icon name="play" size={24} /> <S k="ctaOpen" /></Link>
        </div>
        <div className="end-diya" aria-hidden>
          <Kolam m={3} n={2} cell={90} stroke={6} dot={6} className="end-kolam" />
          <Diya mood="happy" color="#fff1c9" />
        </div>
      </div>
    </section>
  )
}
