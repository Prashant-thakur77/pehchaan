import { useEffect, useState } from 'react'
import { api, ApiError, fetchBlob, type DemoClip, type DemoSamples, type MatchResult } from '../api'
import { Bi } from '../components/Bi'

interface Row {
  clip: DemoClip
  result: MatchResult | null
  error: string | null
}

/** Replays every bundled held-out clip through the real matcher, one by one, with a running score. */
export default function Lab() {
  const [demo, setDemo] = useState<DemoSamples | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [running, setRunning] = useState(false)

  useEffect(() => {
    api.demoSamples().then(setDemo).catch(() => setDemo({ clips: [], synthetic: false }))
  }, [])

  // the "then nahi" / "then galat tha" buttons reuse a clip; each recording is replayed once
  const clips = (demo?.clips ?? []).filter((c) => c.answer === 'haan' && !c.then)

  const runAll = async () => {
    setRunning(true)
    setRows([])
    for (const clip of clips) {
      let row: Row
      try {
        row = { clip, result: await api.match(await fetchBlob(clip.url)), error: null }
      } catch (e) {
        row = { clip, result: null, error: e instanceof ApiError ? `${e.hi} / ${e.en}` : String(e) }
      }
      setRows((r) => [...r, row])
    }
    setRunning(false)
  }

  const scored = rows.filter((r) => r.result)
  const ok = scored.filter((r) => (r.clip.expect ? r.result?.candidates[0]?.id === r.clip.expect : r.result?.outcome === 'reject')).length
  const rej = scored.filter((r) => r.result?.outcome === 'reject').length

  return (
    <main className="page stack lab">
      <h1><Bi k="labTitle" /></h1>
      <p><Bi k="labIntro" /></p>
      {demo?.synthetic && <p className="badge amber small"><Bi k="demoSynthetic" /></p>}
      {demo && clips.length === 0 && <p className="banner amber"><Bi k="labNeedsDemo" /></p>}
      <div className="row">
        <button className="btn big" onClick={() => void runAll()} disabled={running || clips.length === 0}>
          <Bi k="labRun" />
        </button>
        {running && <span aria-live="polite"><Bi k="labRunning" vars={{ k: rows.length, n: clips.length }} /></span>}
      </div>
      {rows.length > 0 && (
        <>
          <p className="digest" aria-live="polite"><Bi k="labScore" vars={{ ok, n: scored.length, rej }} /></p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="table">
            <table className="lab-table">
              <thead>
                <tr><th><Bi k="labClip" /></th><th><Bi k="labExpected" /></th><th><Bi k="labTop" /></th><th><Bi k="labOutcome" /></th><th>ms</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const top = r.result?.candidates[0]
                  const right = r.clip.expect ? top?.id === r.clip.expect : r.result?.outcome === 'reject'
                  return (
                    <tr key={r.clip.id} className={r.result ? (right ? 'ok' : 'bad') : 'bad'}>
                      <td lang="hi">{r.clip.label_hi || r.clip.label}</td>
                      <td>{r.clip.expect ?? '—'}</td>
                      <td>{r.error ?? (r.result?.outcome === 'reject' ? <Bi k="labRefusedOk" /> : `${top?.text ?? '—'} (${top?.pct ?? 0}%)`)}</td>
                      <td>{r.result?.outcome ?? '—'}</td>
                      <td>{r.result?.timing.total_ms ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  )
}
