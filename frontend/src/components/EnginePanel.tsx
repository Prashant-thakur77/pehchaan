import { useEffect, useRef, useState } from 'react'
import { api, type Alignment, type Config, type EngineView, type MatchResult } from '../api'
import { drawAlignment } from '../lib/align'
import { Bi } from './Bi'

/** "Under the hood": every value comes from the API for the latest match; nothing is decorative. */
export function EnginePanel({ match, config, onAsr }: {
  match: MatchResult | null
  config: Config | null
  onAsr?: (text: string | null) => void
}) {
  const [view, setView] = useState<EngineView | null>(null)
  const [expired, setExpired] = useState(false)
  const [asr, setAsr] = useState<{ text: string | null; pending: boolean } | null>(null)
  const uid = match?.utterance_id ?? null

  useEffect(() => {
    setView(null)
    setAsr(null)
    setExpired(false)
    if (!uid) return
    let live = true
    api.engine(uid).then((v) => live && setView(v)).catch(() => live && setExpired(true))
    if (config?.compare_asr) {
      setAsr({ text: null, pending: true })
      const poll = async (k: number) => {
        if (!live || k > 40) return
        try {
          const r = await api.asr(uid)
          if (!live) return
          if (r.pending) window.setTimeout(() => void poll(k + 1), 750)
          else {
            setAsr({ text: r.text, pending: false })
            onAsr?.(r.text ?? '')
          }
        } catch {
          if (live) setAsr(null)
        }
      }
      void poll(0)
    }
    return () => {
      live = false
    }
  }, [uid, config?.compare_asr, onAsr])

  const model = config?.model
  return (
    <details className="engine card" open>
      <summary><Bi k="engTitle" /></summary>
      {model && (
        <p className="small muted model-line">
          {config.features === 'wavlm' ? (
            <Bi k="engModel" vars={{ name: model.name.split('/').pop() ?? model.name, layer: model.layer ?? '-', params: model.params ? `${Math.round(model.params / 1e6)}M` : '-' }} />
          ) : (
            <Bi k="engModelMfcc" />
          )}
        </p>
      )}
      {!match && <p className="muted"><Bi k="engEmpty" /></p>}
      {expired && <p className="muted"><Bi k="engExpired" /></p>}
      {match && view && <EngineBody match={match} view={view} />}
      {asr && (
        <p className="asr-line">
          {asr.pending ? <Bi k="engAsrWait" /> : <><Bi k="engAsr" /> <q lang="hi">{asr.text || '—'}</q></>}
        </p>
      )}
    </details>
  )
}

function EngineBody({ match, view }: { match: MatchResult; view: EngineView }) {
  const t = view.timing
  const d = view.distances
  const maxD = Math.max(view.cutoff * 1.4, ...d.map((x) => x.d)) || 1
  const pos = (x: number) => `${Math.min(100, (100 * x) / maxD).toFixed(1)}%`
  const verdict = match.outcome === 'confident' ? 'engActAfterHaan' : match.outcome === 'ambiguous' ? 'engAsk' : 'engRefuse'
  return (
    <div className="stack">
      <section className="eng-sec">
        <div className="eng-t"><strong><Bi k="engListen" /></strong><span className="small muted"><Bi k="engListenV" vars={{ s: view.seconds, frames: view.frames }} /></span></div>
        <div className="eng-wave" aria-hidden>
          {view.peaks.map((v, i) => <i key={i} style={{ height: `${Math.max(3, Math.round(v * 46))}px` }} />)}
        </div>
      </section>
      <section className="eng-sec">
        <div className="eng-t"><strong><Bi k="engCompare" /></strong></div>
        <div className="aligns">
          {view.align.map((a, i) => <AlignCanvas key={a.phrase_id} a={a} winner={i === 0} d={d.find((x) => x.id === a.phrase_id)?.d} />)}
        </div>
        <p className="small muted"><Bi k="engCompareNote" /></p>
      </section>
      <section className="eng-sec">
        <div className="eng-t"><strong><Bi k="engDecide" /></strong><span className="small muted"><Bi k="engDecideNote" /></span></div>
        <ul className="dist-bars">
          {d.map((x, i) => (
            <li key={x.id} className={i === 0 ? 'top' : ''}>
              <span className="dist-name">{x.text}</span>
              <span className="dist-track">
                <span className="dist-fill" style={{ width: pos(x.d) }} />
                <span className="dist-cutoff" style={{ left: pos(view.cutoff) }} title={`cutoff ${view.cutoff}`} />
              </span>
              <span className="dist-d">{x.d.toFixed(3)}</span>
            </li>
          ))}
        </ul>
        <p className="small"><Bi k="engCutoff" vars={{ cutoff: view.cutoff.toFixed(3) }} /> · <Bi k="engLead" vars={{ margin: match.margin.toFixed(3), needed: (match.margin_needed ?? view.margin_abs).toFixed(3) }} /></p>
        <p className={`verdict ${match.outcome}`}><Bi k={verdict} /></p>
      </section>
      {t.total_ms !== undefined && (
        <p className="small muted timing"><Bi k="engTiming" vars={{ f: t.features_ms ?? 0, d: t.dtw_ms ?? 0, t: t.total_ms }} /></p>
      )}
    </div>
  )
}

function AlignCanvas({ a, winner, d }: { a: Alignment; winner: boolean; d?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) drawAlignment(ref.current, a, winner)
  }, [a, winner])
  return (
    <figure className={`align ${winner ? 'win' : ''}`}>
      <canvas ref={ref} aria-label={`${a.text}: ${a.frames_query} × ${a.frames_stored}`} />
      <figcaption>{a.text} <span className="muted">{d?.toFixed(3)}</span></figcaption>
    </figure>
  )
}
