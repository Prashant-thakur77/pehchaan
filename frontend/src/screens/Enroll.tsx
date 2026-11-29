import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { cancelSpeech } from '../audio/speak'
import { useMic } from '../audio/useMic'
import { say } from '../audio/voice'
import { AddPhraseDialog } from '../components/AddPhraseDialog'
import { Bi } from '../components/Bi'
import { Icon } from '../components/Icon'
import { LevelMeter } from '../components/LevelMeter'
import { MicBanner } from '../components/MicBanner'
import { initial, nextItem, progress, TAKES, type EnrollState } from '../enroll/flow'
import { createEnrollRunner } from '../enroll/runner'
import { tLocal } from '../i18n'
import { useRunnerState } from '../lib/runner'
import { meaningOf } from '../lib/meaning'
import { displayText, usePhrases } from '../lib/phrases'

const IDLE: EnrollState = initial([])

export default function Enroll() {
  const [params] = useSearchParams()
  const only = params.get('phrase') ?? undefined
  const nav = useNavigate()
  const { phrases, reload } = usePhrases()
  const { rec, state: mic, error: micError, level, start: startMic } = useMic(false)
  const [adding, setAdding] = useState(false)
  const [key, setKey] = useState(0)

  const runner = useMemo(
    () => (phrases ? createEnrollRunner(initial(phrases, only), rec) : null),
    [phrases === null, only, key],
  )
  const s = useRunnerState(runner, IDLE)

  useEffect(() => () => {
    runner?.stop()
    rec.cancel()
    cancelSpeech()
  }, [runner, rec])

  const begin = async () => {
    if (!runner) return
    if (mic !== 'on' && !(await startMic())) return
    const cal = await rec.calibrate(2000)
    if (cal.noisy) await say(tLocal('tooNoisy'))
    runner.dispatch({ type: 'START' })
  }

  useEffect(() => {
    if (params.get('start') === '1' && runner && s.phase === 'idle') void begin()
  }, [runner])

  useEffect(() => {
    if (s.phase === 'done' || s.phase === 'stopped') void reload()
  }, [s.phase, reload])

  const item = s.current ? s.plan.find((p) => p.id === s.current) : nextItem(s)
  const phrase = item ? phrases?.find((p) => p.id === item.id) : undefined
  const count = item ? s.counts[item.id] ?? 0 : 0
  const prog = progress(s)
  const running = s.phase === 'speaking' || s.phase === 'listening' || s.phase === 'uploading'

  return (
    <main className="page stack enroll">
      <div className="row between">
        <h1><Bi k="enrollTitle" /></h1>
        <span className="pill"><Bi k="enrollProgress" vars={{ done: prog.done, total: prog.total }} /></span>
      </div>
      {micError && <MicBanner code={micError} onRetry={() => void startMic()} />}

      {s.phase === 'done' || (s.phase === 'idle' && phrases && !nextItem(s) && s.plan.length > 0) ? (
        <section className="card stack center">
          <h2><Bi k="enrollDoneTitle" /></h2>
          <button className="btn big" onClick={() => nav('/app')}><Bi k="enrollGoTalk" /></button>
        </section>
      ) : (
        item && (
          <section className={`card stack center enroll-card phase-${s.phase}`}>
            <div className={`hero phase-${s.phase === 'listening' ? 'listening' : s.phase}`} role="presentation"
              style={{ ['--hue' as string]: s.phase === 'listening' ? 'var(--state-listen)' : meaningOf(item).color,
                ['--level' as string]: s.phase === 'listening' ? level : 0 }}>
              <span className="hero-rings" aria-hidden>
                <span className="ring r3" />
                <span className="ring r2" />
                <span className="ring r1" />
                <span className="hero-core"><Icon name={s.phase === 'listening' ? 'mic' : meaningOf(item).icon} size={52} /></span>
              </span>
            </div>
            <p className="phrase-text huge" lang="hi">{phrase ? displayText(phrase) : item.text}</p>
            {phrase && !phrase.is_system && phrase.sentence_hi && <p className="muted" lang="hi">{phrase.sentence_hi}</p>}
            {item.role === 'haan' && <p className="muted small"><Bi k="enrollHaanNote" /></p>}
            <div className="takes" aria-label={`${count}/${TAKES}`}>
              {Array.from({ length: TAKES }, (_, k) => (
                <span key={k} className={`take-dot ${k < count ? 'done' : ''} ${k === count && running ? 'now' : ''}`} />
              ))}
            </div>
            <p className="state-line" aria-live="polite">
              {s.phase === 'speaking' && <Bi k="enrollSpeaking" />}
              {s.phase === 'listening' && <Bi k="enrollListening" />}
              {s.phase === 'uploading' && <Bi k="enrollUploading" />}
              {!running && count < TAKES && <Bi k="enrollTake" vars={{ k: count + 1, n: TAKES }} />}
            </p>
            <LevelMeter level={level} active={s.phase === 'listening'} />
            {s.error && <p className="banner red" role="alert">{s.error.hi}<br />{s.error.en}</p>}
            <div className="row center">
              {!running ? (
                <button className="btn big" onClick={() => void begin()} disabled={!runner}>
                  <Bi k={s.phase === 'idle' ? 'enrollStart' : 'enrollContinue'} />
                </button>
              ) : (
                <button className="btn ghost" onClick={() => {
                  runner?.dispatch({ type: 'LATER' })
                  rec.cancel()
                  cancelSpeech()
                }}>
                  <Bi k="enrollLater" />
                </button>
              )}
            </div>
          </section>
        )
      )}

      {s.learned && (
        <LearnedBadge pct={s.learned.selfRecognition} text={phrases?.find((p) => p.id === s.learned?.id)?.text ?? ''} />
      )}

      <div className="row">
        <button className="btn secondary" onClick={() => setAdding(true)}><Bi k="addPhrase" /></button>
        <Link className="btn ghost" to="/app/phrases"><Bi k="navPhrases" /></Link>
      </div>
      {adding && (
        <AddPhraseDialog
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false)
            void reload().then(() => setKey((k) => k + 1))
          }}
        />
      )}
    </main>
  )
}

function LearnedBadge({ pct, text }: { pct: number | null; text: string }) {
  if (pct === null) return null
  const low = pct < 67
  return (
    <p className={`badge ${low ? 'amber' : 'green'}`} role="status">
      <strong>{text}</strong> · <Bi k={low ? 'enrollSelfRecLow' : 'enrollSelfRec'} vars={{ pct }} />
    </p>
  )
}
