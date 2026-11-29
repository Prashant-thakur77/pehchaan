import { useEffect, useState } from 'react'
import type { Phrase } from '../api'
import { lamps, readLog, onCelebrate } from '../lib/journey'
import { Bi } from './Bi'
import { Lamp } from './Lamp'

/** "My lamps": every milestone as a clay lamp, lit when reached. */
export function Lamps({ phrases }: { phrases: Phrase[] }) {
  const [log, setLog] = useState(readLog)
  useEffect(() => onCelebrate(() => setLog(readLog())), [])
  const all = lamps(phrases, log)
  const lit = all.filter((l) => l.lit).length
  return (
    <section className="lamps card" aria-labelledby="lamps-title">
      <div className="row between">
        <h2 id="lamps-title"><Bi k="lampsTitle" /></h2>
        <span className="pill"><Bi k="lampsCount" vars={{ lit, n: all.length }} /></span>
      </div>
      <p className="note"><Bi k="lampsNote" /></p>
      <ul className="lamp-grid">
        {all.map((l) => (
          <li key={l.id} className={l.lit ? 'lit' : ''}>
            <Lamp lit={l.lit} size={56} />
            <span className="lamp-label"><Bi k={l.label} /></span>
            {!l.lit && l.need > 1 && <span className="lamp-prog">{l.have}/{l.need}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
