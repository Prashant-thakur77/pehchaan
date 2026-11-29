import type { Candidate } from '../api'
import { info } from '../lib/language'
import { meaningOf } from '../lib/meaning'
import { readbackText } from '../talk/machine'
import { Bi } from './Bi'
import { Icon } from './Icon'

/** The read-back question, written as big as the phrase itself. The best guess is first and primary. */
export function AskCard({ asking, other, question, heardBy }: {
  asking: Candidate
  other?: Candidate | null
  question: string | null
  heardBy?: string | null
}) {
  const m = meaningOf(asking)
  return (
    <section className={`ask-card ${asking.urgent ? 'urgent' : ''}`} aria-live="assertive">
      {question && <p className="ask-question" lang="hi">{question}</p>}
      <p className="phrase-text huge ask-main" lang="hi">{readbackText(asking)}</p>
      <div className="ask-chips">
        <span className="chip" style={{ ['--chip' as string]: m.color }}>
          <Icon name={m.icon} size={22} /> {asking.text} · {asking.pct}%
        </span>
        {other && (
          <span className="chip outline">
            <Bi k="talkOr" /> <span lang="hi">{readbackText(other)}</span>
          </span>
        )}
      </div>
      <div className="ask-answers" aria-hidden>
        <span className="ans yes">{info().yes}</span>
        <span className="ans no">{info().no}</span>
      </div>
      {heardBy !== undefined && heardBy !== null && (
        <p className="heard-by small">
          {heardBy ? <Bi k="talkHeardBy" vars={{ text: heardBy }} /> : <Bi k="talkNothingUnderstood" />}
        </p>
      )}
    </section>
  )
}
