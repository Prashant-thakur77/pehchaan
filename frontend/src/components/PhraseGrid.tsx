import type { Phrase } from '../api'
import { meaningOf } from '../lib/meaning'
import { displayText } from '../lib/phrases'
import { Bi } from './Bi'
import { Icon } from './Icon'

export interface PhraseActions {
  onUrgent(p: Phrase): void
  onEdit(p: Phrase): void
  onPlay(p: Phrase): void
  onRerecord(p: Phrase): void
  onDelete(p: Phrase): void
}

const REDO_BELOW = 67

/** One card per phrase: sample count, self-recognition, nearest confusion, and the caregiver's actions. */
export function PhraseGrid({ phrases, actions }: { phrases: Phrase[]; actions: PhraseActions }) {
  return (
    <ul className="phrase-grid">
      {phrases.map((p) => {
        const sr = p.self_recognition
        const low = sr !== null && sr < REDO_BELOW
        const m = meaningOf(p)
        return (
          <li key={p.id} className={`card phrase-card ${p.urgent ? 'urgent' : ''} ${p.is_system ? 'system' : ''}`}
            style={p.is_system ? undefined : { ['--tile' as string]: m.color }}>
            <div className="tile-head">
              <span className="tile-icon" aria-hidden><Icon name={m.icon} size={30} /></span>
              <span className="tags">
                {p.is_system && <span className="tag sys-tag"><Bi k="phSystem" /></span>}
                {p.kind === 'sound' && <span className="tag sound-tag"><Bi k="phSound" /></span>}
                {p.urgent && <span className="tag urgent-tag"><Bi k="phUrgentOn" /></span>}
              </span>
              {p.confirmed > 0 && <span className="tag learned-tag"><Bi k="phLearnedMore" vars={{ n: p.confirmed }} /></span>}
            </div>
            <p className="phrase-text" lang="hi">{displayText(p)}</p>
            {!p.is_system && <p className="muted" lang="hi">{p.sentence_hi || p.sentence}</p>}
            <p className="small">
              {p.samples === 0 ? <Bi k="phNotEnrolled" /> : <Bi k="phSamples" vars={{ n: p.samples }} />}
            </p>
            {sr !== null && (
              <>
                <div className="bar-track" aria-hidden><span style={{ width: `${sr}%` }} /></div>
                <p className={`badge ${low ? 'amber' : 'green'}`}>
                  <Bi k={low ? 'phRedo' : 'phSelfRec'} vars={{ pct: sr }} />
                </p>
              </>
            )}
            {p.confusion && <p className="small muted"><Bi k="phOftenMixed" vars={{ text: p.confusion.text }} /></p>}
            <div className="row actions">
              {!p.is_system && (
                <button className={`btn ${p.urgent ? 'danger' : 'secondary'}`} aria-pressed={p.urgent} onClick={() => actions.onUrgent(p)}>
                  <Bi k={p.urgent ? 'phUrgentOn' : 'phUrgentOff'} />
                </button>
              )}
              {!p.is_system && <button className="btn secondary" onClick={() => actions.onEdit(p)}><Bi k="phEdit" /></button>}
              {p.samples > 0 && <button className="btn secondary" onClick={() => actions.onPlay(p)}><Bi k="phPlay" /></button>}
              <button className="btn secondary" onClick={() => actions.onRerecord(p)}>
                <Bi k={p.samples > 0 ? 'phRerecord' : 'phTeach'} />
              </button>
              {!p.is_system && <button className="btn ghost" onClick={() => actions.onDelete(p)}><Bi k="phDelete" /></button>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
