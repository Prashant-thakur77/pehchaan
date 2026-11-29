import type { Candidate } from '../api'
import { readbackText } from '../talk/machine'
import { Bi } from './Bi'

/** The read-back question, written as big as the phrase itself. The best guess is first and primary. */
export function AskCard({ asking, other, question, heardBy }: {
  asking: Candidate
  other?: Candidate | null
  question: string | null
  heardBy?: string | null
}) {
  return (
    <section className={`ask-card card ${asking.urgent ? 'urgent' : ''}`} aria-live="assertive">
      {question && <p className="ask-question" lang="hi">{question}</p>}
      <p className="phrase-text huge ask-main" lang="hi">{readbackText(asking)}</p>
      <p className="muted ask-sub">{asking.text} · {asking.pct}%</p>
      {other && (
        <p className="ask-other muted">
          <Bi k="talkOr" /> <span lang="hi">{readbackText(other)}</span>
        </p>
      )}
      <div className="ask-answers" aria-hidden>
        <span className="ans yes">हाँ</span>
        <span className="ans no">नहीं</span>
      </div>
      {heardBy !== undefined && heardBy !== null && (
        <p className="heard-by small">
          {heardBy ? <Bi k="talkHeardBy" vars={{ text: heardBy }} /> : <Bi k="talkNothingUnderstood" />}
        </p>
      )}
    </section>
  )
}
