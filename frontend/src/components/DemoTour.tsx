import { useEffect, useState } from 'react'
import { api, type DemoClip, type DemoSamples as Demo } from '../api'
import type { Key } from '../i18n'
import { Bi } from './Bi'
import { Icon } from './Icon'

const STEPS: { k: Key; now: Key; icon: string }[] = [
  { k: 'tourStep1', now: 'tourNow1', icon: 'sound' },
  { k: 'tourStep2', now: 'tourNow2', icon: 'wave' },
  { k: 'tourStep3', now: 'tourNow3', icon: 'speak' },
  { k: 'tourStep4', now: 'tourNow4', icon: 'check' },
  { k: 'tourStep5', now: 'tourNow5', icon: 'speak' },
]

/** Which of the five steps the voice loop is in (null when nothing is running). */
export function tourStep(phase: string | undefined): number | null {
  switch (phase) {
    case 'calibrating':
    case 'listening':
      return 0
    case 'thinking':
      return 1
    case 'asking':
      return 2
    case 'confirming':
      return 3
    case 'speaking':
    case 'retract':
      return 4
    default:
      return null
  }
}

/**
 * Try the app without a microphone: one big button runs a real held-out recording through the same
 * path as the mic, and a five-step rail lights up with what the app is doing right now. The other
 * recordings (a "no", an unknown sound, "it was wrong") are one tap away below.
 */
export function DemoTour({ onPlay, busy, phase }: { onPlay: (clip: DemoClip, demo: Demo) => void; busy: boolean; phase?: string }) {
  const [demo, setDemo] = useState<Demo | null>(null)
  const [started, setStarted] = useState(false)
  const [furthest, setFurthest] = useState(-1)
  useEffect(() => {
    api.demoSamples().then(setDemo).catch(() => setDemo({ clips: [], synthetic: false }))
  }, [])
  const step = started ? tourStep(phase) : null
  useEffect(() => {
    if (step !== null) setFurthest((f) => (step === 0 && f === 4 ? 0 : Math.max(f, step)))
  }, [step])
  if (!demo) return null
  const main = demo.clips.find((c) => c.id === 'paani') ?? demo.clips.find((c) => c.answer !== 'nahi' && !c.then) ?? demo.clips[0]
  const play = (c: DemoClip) => {
    setStarted(true)
    setFurthest(-1)
    onPlay(c, demo)
  }
  const done = started && furthest === 4 && step === 0
  const current = done ? null : step

  return (
    <section className="tour" aria-labelledby="tour-title">
      <h2 id="tour-title"><Bi k="tourTitle" /></h2>
      <p className="tour-note"><Bi k="tourNote" /></p>
      {demo.synthetic && <p className="badge amber small"><Bi k="demoSynthetic" /></p>}
      {main && (
        <button className="btn xl primary tour-play" disabled={busy} onClick={() => play(main)} data-clip={main.id}>
          <Icon name="play" size={26} /> <Bi k="tourPlay" />
        </button>
      )}
      <ol className="tour-rail" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.k} className={i === current ? 'now' : i <= furthest ? 'done' : ''} aria-current={i === current ? 'step' : undefined}>
            <span className="tour-dot"><Icon name={i <= furthest && i !== current ? 'check' : s.icon} size={18} /></span>
            <span className="tour-label"><Bi k={s.k} /></span>
          </li>
        ))}
      </ol>
      <p className="tour-now" aria-live="polite">{current !== null ? <Bi k={STEPS[current].now} /> : ' '}</p>
      {demo.clips.length > 1 && (
        <>
          <h3 className="tour-more"><Bi k="tourMore" /></h3>
          <div className="demo-grid">
            {demo.clips.filter((c) => c !== main).map((c) => (
              <button key={c.id} className={`btn secondary demo-btn ${c.answer === 'nahi' ? 'nahi' : ''}`} disabled={busy}
                onClick={() => play(c)} data-clip={c.id}>
                <span className="bi">
                  <span className="bi-hi" lang="hi">{c.label_hi || c.label}</span>
                  <span className="bi-en">{c.label}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
