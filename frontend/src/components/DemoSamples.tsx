import { useEffect, useState } from 'react'
import { api, type DemoClip, type DemoSamples as Demo } from '../api'
import { Bi } from './Bi'

/** Bundled held-out clips: each one runs the exact same voice loop as the microphone. */
export function DemoSamples({ onPlay, busy }: { onPlay: (clip: DemoClip, demo: Demo) => void; busy: boolean }) {
  const [demo, setDemo] = useState<Demo | null>(null)
  useEffect(() => {
    api.demoSamples().then(setDemo).catch(() => setDemo({ clips: [], synthetic: false }))
  }, [])
  if (!demo) return null
  return (
    <section className="card stack demo-samples" aria-labelledby="demo-title">
      <h2 id="demo-title"><Bi k="demoTitle" /></h2>
      <p className="small muted"><Bi k="demoNote" /></p>
      {demo.synthetic && <p className="badge amber small"><Bi k="demoSynthetic" /></p>}
      {demo.clips.length === 0 && <p className="muted"><Bi k="demoNone" /></p>}
      <div className="demo-grid">
        {demo.clips.map((c) => (
          <button key={c.id} className={`btn secondary demo-btn ${c.answer === 'nahi' ? 'nahi' : ''}`} disabled={busy}
            onClick={() => onPlay(c, demo)} data-clip={c.id}>
            <span className="bi">
              <span className="bi-hi" lang="hi">{c.label_hi || c.label}</span>
              <span className="bi-en">{c.label}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
