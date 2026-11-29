import { useEffect, useState } from 'react'
import { api, type Phrase } from '../api'
import type { Recorder } from '../audio/recorder'
import { both } from '../i18n'
import { displayText } from '../lib/phrases'
import { Bi } from './Bi'

const REASON: Record<string, Parameters<typeof both>[0]> = {
  too_short: 'enrollTooShort',
  too_quiet: 'enrollTooQuiet',
  clipped: 'enrollClipped',
  too_long: 'enrollTooLong',
}

/** Debug helper: record held-out demo clips and evaluation sessions (kept apart from the teaching). */
export function RecordHelper({ rec, ensureMic, phrases }: { rec: Recorder; ensureMic: () => Promise<boolean>; phrases: Phrase[] }) {
  const [kind, setKind] = useState<'demo' | 'eval'>('demo')
  const [label, setLabel] = useState(phrases[0]?.id ?? 'sys-haan')
  const [speaker, setSpeaker] = useState('prashant')
  const [session, setSession] = useState(1)
  const [other, setOther] = useState('extra1')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ hi: string; en: string } | null>(null)
  const [counts, setCounts] = useState<{ demo: string[]; eval: Record<string, number> }>({ demo: [], eval: {} })

  useEffect(() => {
    void api.recordings().then(setCounts).catch(() => undefined)
  }, [])

  const go = async () => {
    if (!(await ensureMic())) return
    setBusy(true)
    setMsg(both('debugListening'))
    const b = await rec.recordOne({ timeoutMs: 10000 })
    if (!b) {
      setMsg(both('debugNothingHeard'))
    } else {
      const r = await api.saveRecording(b, { kind, label: label === '__other' ? other : label, speaker, session })
      setMsg(r.ok ? both('recSaved', { path: r.path ?? '' }) : both(REASON[r.reason ?? 'too_short']))
      setCounts(await api.recordings())
    }
    setBusy(false)
  }

  const lbl = label === '__other' ? other : label
  const n = kind === 'demo' ? (counts.demo.includes(lbl) ? 1 : 0) : counts.eval[`${speaker}/session${session}/${lbl}`] ?? 0
  return (
    <section className="card stack">
      <h2><Bi k="recTitle" /></h2>
      <p className="small muted"><Bi k="recNote" /></p>
      <div className="row">
        <label><Bi k="recKind" />
          <select value={kind} onChange={(e) => setKind(e.target.value as 'demo' | 'eval')}>
            <option value="demo">{both('recKindDemo').hi} / {both('recKindDemo').en}</option>
            <option value="eval">{both('recKindEval').hi} / {both('recKindEval').en}</option>
          </select>
        </label>
        <label><Bi k="recPhrase" />
          <select value={label} onChange={(e) => setLabel(e.target.value)}>
            {phrases.map((p) => <option key={p.id} value={p.id}>{displayText(p)}</option>)}
            {kind === 'eval' && <option value="__other">{both('recOtherWord').hi} / {both('recOtherWord').en}</option>}
          </select>
        </label>
        {kind === 'eval' && label === '__other' && (
          <label><Bi k="recOtherLabel" /><input value={other} onChange={(e) => setOther(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} /></label>
        )}
        {kind === 'eval' && (
          <>
            <label><Bi k="recSpeaker" /><input value={speaker} onChange={(e) => setSpeaker(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} /></label>
            <label><Bi k="recSession" />
              <select value={session} onChange={(e) => setSession(Number(e.target.value))}>
                {[1, 2, 3].map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
          </>
        )}
      </div>
      <div className="row">
        <button className="btn" onClick={() => void go()} disabled={busy}><Bi k="recGo" /></button>
        <span className="pill"><Bi k="recCounts" vars={{ n }} /></span>
      </div>
      {msg && <p aria-live="polite">{msg.hi}<br /><span className="small muted">{msg.en}</span></p>}
    </section>
  )
}
