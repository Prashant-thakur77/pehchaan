import { useEffect, useState } from 'react'
import { api } from '../api'
import { Bi } from '../components/Bi'
import type { Key } from '../i18n'
import { OUTCOMES, pct, readProof, type OutcomeKey, type ProofData } from '../lib/proof'

const COLOR: Record<OutcomeKey, string> = {
  correct: 'var(--ok)',
  correct_after_asking: '#a9e6b8',
  asked_again: '#c9bcab',
  rejected: '#e5c07b',
  wrong_action: 'var(--urgent)',
}

export default function Proof() {
  const [p, setP] = useState<ProofData | null | undefined>(undefined)
  useEffect(() => {
    api.proof().then((r) => setP(readProof(r))).catch(() => setP(null))
  }, [])
  return (
    <main className="page stack proof">
      <h1><Bi k="prTitle" /></h1>
      {p === undefined && <p className="muted"><Bi k="loading" /></p>}
      {p === null && <p className="banner amber"><Bi k="prNone" /></p>}
      {p && (
        <>
          {p.corpus && <Real c={p.corpus} />}
          {p.synthetic && <p className="banner amber" role="note"><Bi k="prSynthetic" /></p>}
          <Speakers p={p} />
          <Outcomes p={p} />
          <Takes p={p} />
          <Reject p={p} />
          <AbTable p={p} />
          <RealUser p={p} />
          {p.negative && (
            <Section title="prNegative" caption="prNegativeCap">
              <p className="negative">{p.negative}</p>
            </Section>
          )}
          {p.thresholds.cutoff !== undefined && (
            <p className="small muted">
              <Bi k="prThresholds" vars={{ cutoff: String(p.thresholds.cutoff), margin: String(p.thresholds.margin), method: String(p.thresholds.method ?? '') }} />
            </p>
          )}
        </>
      )}
      <p className="proof-footer"><Bi k="prFooter" /></p>
    </main>
  )
}

function Real({ c }: { c: NonNullable<ProofData['corpus']> }) {
  return (
    <section className="card stack proof-card" aria-labelledby="real-title">
      <h2 id="real-title"><Bi k="prReal" /></h2>
      <div className="stat-tiles">
        <div className="stat"><div className="stat-num">{pct(c.assistant)}</div><Bi k="prTileAssistant" /></div>
        <div className="stat hot"><div className="stat-num">{pct(c.understood)}</div><Bi k="prTileUs" /></div>
        <div className="stat"><div className="stat-num">{pct(c.wrong)}</div><Bi k="prTileWrong" /></div>
        <div className="stat"><div className="stat-num">{pct(c.noiseRefused)}</div><Bi k="prTileNoise" /></div>
      </div>
      <h3><Bi k="prPerPerson" /></h3>
      <SpeakerDots rows={c.speakers} />
      <p className="small muted caption"><Bi k="prRealCap" vars={{ n: c.speakers.length }} /></p>
    </section>
  )
}

function SpeakerDots({ rows }: { rows: ProofData['speakers'] }) {
  const W = 560
  const X = (v: number) => 120 + v * (W - 190)
  const H = 40
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * H + 30}`} role="img" className="chart" aria-label="per person">
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={4} y2={rows.length * H + 6} stroke="var(--line)" />
          <text x={X(v)} y={rows.length * H + 22} textAnchor="middle" className="axis">{pct(v)}</text>
        </g>
      ))}
      {rows.map((s, i) => {
        const y = i * H + H / 2 + 4
        const b = s.pehchaan ?? 0
        const a = s.assistant
        return (
          <g key={s.speaker}>
            <text x={0} y={y + 5} className="label">{s.speaker}</text>
            {a !== null && <line x1={X(a)} x2={X(b)} y1={y} y2={y} stroke="var(--line-strong)" strokeWidth={4} />}
            {a !== null && <circle cx={X(a)} cy={y} r={7} fill="var(--state-ask)" />}
            <circle cx={X(b)} cy={y} r={8} fill="var(--brand)" />
            <text x={X(b) + 14} y={y + 5} className="val strong">{pct(s.pehchaan)}</text>
          </g>
        )
      })}
    </svg>
  )
}

function Section({ title, caption, children }: { title: Key; caption: Key; children: React.ReactNode }) {
  return (
    <section className="card stack proof-card">
      <h2><Bi k={title} /></h2>
      {children}
      <p className="small muted caption"><Bi k={caption} /></p>
    </section>
  )
}

function Speakers({ p }: { p: ProofData }) {
  const W = 560
  const X = (v: number) => 150 + v * (W - 210)
  const H = 44
  const rows = p.speakers
  return (
    <Section title="prSpeakers" caption="prSpeakersCap">
      <div className="legend">
        <span><i style={{ background: 'var(--state-ask)' }} /><Bi k="prAssistant" /></span>
        <span><i style={{ background: 'var(--ok)' }} /><Bi k="prPehchaan" /></span>
      </div>
      <svg viewBox={`0 0 ${W} ${rows.length * H + 30}`} role="img" className="chart" aria-label="Pehchaan vs normal assistant per speaker">
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={4} y2={rows.length * H + 6} stroke="var(--line)" />
            <text x={X(v)} y={rows.length * H + 22} textAnchor="middle" className="axis">{pct(v)}</text>
          </g>
        ))}
        {rows.map((s, i) => {
          const y = i * H + H / 2 + 4
          const b = s.pehchaan ?? 0
          const a = s.assistant
          return (
            <g key={s.speaker}>
              <text x={0} y={y + 5} className="label">{s.speaker}</text>
              {a !== null && <line x1={X(a)} x2={X(b)} y1={y} y2={y} stroke="var(--line)" strokeWidth={4} />}
              {a !== null && <circle cx={X(a)} cy={y} r={8} fill="var(--state-ask)" />}
              {a !== null && <text x={X(a) - 12} y={y + 5} textAnchor="end" className="val">{pct(a)}</text>}
              <circle cx={X(b)} cy={y} r={9} fill="var(--ok)" />
              <text x={X(b) + 16} y={y + 5} className="val strong">{pct(s.pehchaan)}</text>
              {a === null && <text x={X(0)} y={y - 12} className="axis"><tspan>{'—'}</tspan></text>}
            </g>
          )
        })}
      </svg>
      {rows.some((s) => s.assistant === null) && <p className="small muted"><Bi k="prAssistant" />: <Bi k="prNotRun" /></p>}
    </Section>
  )
}

function StackBar({ label, rates, n }: { label: string; rates: Record<OutcomeKey, number>; n?: number }) {
  return (
    <div className="stackbar-row">
      <span className="stackbar-label">{label}{n ? ` (n=${n})` : ''}</span>
      <div className="stackbar" role="img" aria-label={OUTCOMES.map((k) => `${k} ${pct(rates[k])}`).join(', ')}>
        {OUTCOMES.map((k) => rates[k] > 0 && (
          <span key={k} style={{ width: `${rates[k] * 100}%`, background: COLOR[k] }} title={`${k} ${pct(rates[k])}`}>
            {rates[k] >= 0.08 ? pct(rates[k]) : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

function Outcomes({ p }: { p: ProofData }) {
  return (
    <Section title="prOutcomes" caption="prOutcomesCap">
      <div className="legend">
        {OUTCOMES.map((k) => (
          <span key={k}><i style={{ background: COLOR[k] }} /><Bi k={`oc_${k}` as Key} /> {p.pooledRates && pct(p.pooledRates[k])}</span>
        ))}
      </div>
      {p.pooledRates && <StackBar label="∑" rates={p.pooledRates} n={Number(p.summary.n_test ?? 0)} />}
      {p.speakers.map((s) => <StackBar key={s.speaker} label={s.speaker} rates={s.rates} n={s.n} />)}
    </Section>
  )
}

function Takes({ p }: { p: ProofData }) {
  if (!p.takes.length) return null
  return (
    <Section title="prTakes" caption="prTakesCap">
      <div className="bars">
        {p.takes.map((t) => (
          <div key={t.takes} className="bar-col">
            <span className="bar-val">{pct(t.understood)}</span>
            <span className="bar" style={{ height: `${(t.understood ?? 0) * 140}px` }} />
            <Bi k="prTakesN" vars={{ n: t.takes }} />
          </div>
        ))}
      </div>
    </Section>
  )
}

function Reject({ p }: { p: ProofData }) {
  return (
    <Section title="prReject" caption="prRejectCap">
      {p.reject.map((r) => (
        <div key={r.group} className="hbar-row">
          <span className="stackbar-label"><Bi k={`rj_${r.group}` as Key} /> (n={r.n})</span>
          <div className="hbar"><span style={{ width: `${(r.refused ?? 0) * 100}%` }} /></div>
          <span className="hbar-val">{pct(r.refused)}</span>
        </div>
      ))}
      <ul className="false-haan">
        {p.falseHaan.map((f) => (
          <li key={f.group} className={f.haan ? 'bad' : ''}>
            <Bi k={`rj_${f.group}` as Key} />: <Bi k="prHeardHaan" vars={{ k: f.haan, n: f.n }} />
          </li>
        ))}
      </ul>
    </Section>
  )
}

function AbTable({ p }: { p: ProofData }) {
  if (!p.ab.length) return null
  return (
    <Section title="prAb" caption="prAbCap">
      <div className="table-wrap" tabIndex={0} role="region" aria-label="table">
        <table>
          <thead>
            <tr><th><Bi k="prChange" /></th><th><Bi k="prRanked" /></th><th><Bi k="prUnderstood" /></th><th><Bi k="prWrong" /></th></tr>
          </thead>
          <tbody>
            {p.ab.map((a) => (
              <tr key={a.change}><td>{a.change}</td><td>{pct(a.top1)}</td><td>{pct(a.understood)}</td><td>{pct(a.wrong)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function RealUser({ p }: { p: ProofData }) {
  const r = p.realUser
  return (
    <Section title="prRealUser" caption="prRealUserCap">
      {r.found ? (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="table">
          <table>
            <tbody>
              <tr><th><Bi k="prAttempts" /></th><td>{String(r.attempts)}</td></tr>
              <tr><th><Bi k="prFirstTry" /></th><td>{String(r.first_try)}</td></tr>
              <tr><th><Bi k="prSecondGuess" /></th><td>{String(r.second_guess)}</td></tr>
              <tr><th><Bi k="prRefused" /></th><td>{String(r.rejected)}</td></tr>
              <tr><th><Bi k="prWrong" /></th><td><strong>{String(r.wrong_actions)}</strong></td></tr>
              <tr><th><Bi k="prMedianSec" /></th><td>{String(r.median_seconds_to_understood)}</td></tr>
            </tbody>
          </table>
          {Array.isArray(r.quotes) && r.quotes.map((q) => <blockquote key={String(q)}>{String(q)}</blockquote>)}
        </div>
      ) : (
        <p className="muted">{String(r.note ?? '')}</p>
      )}
    </Section>
  )
}
